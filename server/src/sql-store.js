// The SQLite storage of a Durable Object as a small key-value store. Nothing is written until the first `put`, so
// asking after a PIN that nobody uses leaves nothing behind.
export function sqlStore(storage) {
  const { sql } = storage
  const stats = { rows: 0 }
  let ready = false
  const table = () => (ready ||= sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'kv'").toArray().length > 0)

  function write(query, ...values) {
    const cursor = sql.exec(query, ...values)
    cursor.toArray()
    stats.rows += cursor.rowsWritten
  }

  return {
    stats,
    get(key) {
      if (!table()) return
      const [row] = sql.exec('SELECT v FROM kv WHERE k = ?', key).toArray()
      return row && JSON.parse(row.v)
    },
    entries(prefix) {
      if (!table()) return []
      return sql.exec('SELECT k, v FROM kv WHERE k >= ? AND k < ?', prefix, `${prefix}\uffff`).toArray()
        .map((row) => [row.k, JSON.parse(row.v)])
    },
    put(key, value) {
      if (!table()) {
        sql.exec('CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID')
        ready = true
      }
      write('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', key, JSON.stringify(value))
    },
    delete(key) {
      if (table()) write('DELETE FROM kv WHERE k = ?', key)
    },
    clear() {
      if (table()) sql.exec('DROP TABLE kv')
      ready = false
    },
  }
}
