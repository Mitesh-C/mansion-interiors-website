const bucket = 'manstone-gallery';
const imageTable = 'manstone_gallery';
const quoteTable = 'manstone_quotes';
const sessionTable = 'manstone_sessions';
const galleryFields = 'id,category,title_en,title_ar';
const imageFilter = {published:'eq.true'};

class StorageError extends Error {
  constructor(status) { super('Supabase request failed (' + status + ')'); this.status = status; }
}

export function createSupabase(projectUrl, secret, request = fetch) {
  const origin = new URL(projectUrl).origin;
  const headers = {apikey:secret};
  if (secret.startsWith('eyJ')) headers.Authorization = 'Bearer ' + secret;

  async function upstream(path, options = {}) {
    const response = await request(new URL(path, origin), {
      ...options, redirect:'error', headers:{...headers,...options.headers}, signal:AbortSignal.timeout(15000)
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new StorageError(response.status);
    }
    return response;
  }

  async function rest(table, method = 'GET', filter = {}, body, prefer) {
    const query = new URLSearchParams(filter);
    const response = await upstream('/rest/v1/' + table + '?' + query, {
      method, headers:{
        ...(body===undefined ? {} : {'Content-Type':'application/json'}),
        ...(prefer ? {Prefer:prefer} : {})
      },
      body:body===undefined ? undefined : JSON.stringify(body)
    });
    const payload=await response.text();
    return payload ? JSON.parse(payload) : null;
  }

  async function storage(path, options) {
    return upstream('/storage/v1/object/' + path, options);
  }

  async function all(table, filter) {
    const results=[];
    for (let offset=0;; offset+=500) {
      const page=await rest(table,'GET',{...filter,limit:'500',offset:String(offset)});
      results.push(...page);
      if (page.length<500) return results;
    }
  }
  const first = async (table, filter) => (await rest(table,'GET',{...filter,limit:'1'}))[0] ?? null;
  const idFilter = (id) => ({id:'eq.'+id});
  const batchFilter = (batch) => ({batch_id:'eq.'+batch});

  return {
    origin,
    data:{
      images:() => all(imageTable,{...imageFilter,select:galleryFields,order:'created_at.desc,id.asc'}),
      hiddenImages:() => all('manstone_hidden_seed',{select:'id',order:'id.asc'}),
      image:(id) => first(imageTable,{...imageFilter,...idFilter(id),select:'id,mime'}),
      hideImage:(id) => rest('manstone_hidden_seed','POST',{on_conflict:'id'},{id},'resolution=ignore-duplicates,return=minimal'),
      deleteImage:(id) => rest(imageTable,'DELETE',idFilter(id)),
      quotes:() => all(quoteTable,{order:'created_at.desc,id.desc'}),
      quote:(id) => first(quoteTable,idFilter(id)),
      addQuote:(quote) => rest(quoteTable,'POST',{},quote,'return=minimal'),
      setEmailStatus:(id,status) => rest(quoteTable,'PATCH',{...idFilter(id),email_status:'neq.sent'},{email_status:status},'return=minimal')
    },
    sessions:{
      get:(id,now) => first(sessionTable,{...idFilter(id),expires_at:'gt.'+now.toISOString()}),
      create:(id,expires) => rest(sessionTable,'POST',{}, {id,expires_at:expires.toISOString()},'return=minimal'),
      remove:(id) => rest(sessionTable,'DELETE',idFilter(id)),
      expire:(now) => rest(sessionTable,'DELETE',{expires_at:'lte.'+now.toISOString()})
    },
    rateLimit:(key,max,windowSeconds=60) => rest('rpc/manstone_use_limit','POST',{}, {attempt_id:key,max_count:max,window_seconds:windowSeconds}),
    clearRateLimits:(now) => rest('manstone_rate_limits','DELETE',{started_at:'lt.'+now.toISOString()}),
    uploads:{
      create:(rows) => rest(imageTable,'POST',{},rows,'return=minimal'),
      batch:(id) => rest(imageTable,'GET',{...batchFilter(id),order:'id.asc'}),
      publish:(id) => rest(imageTable,'PATCH',{...batchFilter(id),published:'eq.false'},{published:true},'return=minimal'),
      stale:(cutoff) => rest(imageTable,'GET',{published:'eq.false',created_at:'lt.'+cutoff.toISOString(),select:'id',limit:'50'}),
      removeRecords:(ids) => rest(imageTable,'DELETE',{id:'in.('+ids.join(',')+')',published:'eq.false'}),
      async sign(id) {
        const response=await storage('upload/sign/'+bucket+'/'+id,{method:'POST',headers:{'x-upsert':'false'}});
        const {url}=await response.json();
        if (typeof url !== 'string') throw new Error('Supabase did not issue an upload URL');
        const endpoint=new URL('/storage/v1/object/upload/sign/'+bucket+'/'+id,origin);
        const supplied=new URL(url,origin);
        const token=supplied.searchParams.get('token');
        if (supplied.origin!==origin || !token) throw new Error('Supabase returned an invalid upload URL');
        endpoint.searchParams.set('token',token);
        return endpoint.href;
      },
      async read(id) {
        try {
          return await storage('authenticated/'+bucket+'/'+id);
        } catch (error) {
          if (error.status===404) return null;
          throw error;
        }
      },
      async remove(ids) {
        if (!ids.length) return;
        const response=await storage(bucket,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefixes:ids})});
        await response.body?.cancel();
      }
    }
  };
}
