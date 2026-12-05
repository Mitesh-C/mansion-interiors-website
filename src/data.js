function siteData(env) {
  if (env.DATA) return env.DATA;
  const db = env.DB;
  const query = (sql, ...params) => params.length ? db.prepare(sql).bind(...params) : db.prepare(sql);
  const rows = async (sql) => (await query(sql).all()).results;
  return {
    images: () => rows('SELECT id, category, title_en, title_ar FROM gallery ORDER BY created_at DESC, id'),
    hiddenImages: () => rows('SELECT id FROM hidden_seed'),
    image: (id) => query('SELECT id FROM gallery WHERE id=?', id).first(),
    addImages: (images) => db.batch(images.map(({id,category,title_en,title_ar}) =>
      query('INSERT INTO gallery (id, category, title_en, title_ar) VALUES (?, ?, ?, ?)',id,category,title_en,title_ar))),
    hideImage: (id) => query('INSERT OR IGNORE INTO hidden_seed (id) VALUES (?)',id).run(),
    deleteImage: (id) => query('DELETE FROM gallery WHERE id=?',id).run(),
    quotes: () => rows('SELECT * FROM quotes ORDER BY created_at DESC, id DESC'),
    quote: (id) => query('SELECT * FROM quotes WHERE id=?',id).first(),
    addQuote: (q) => query('INSERT INTO quotes (id, name, address, phone, email, description) VALUES (?, ?, ?, ?, ?, ?)',
      q.id,q.name,q.address,q.phone,q.email,q.description).run(),
    setEmailStatus: (id,status) => query("UPDATE quotes SET email_status=? WHERE id=? AND email_status!='sent'",status,id).run()
  };
}
