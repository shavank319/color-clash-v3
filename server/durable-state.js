// Single-instance durable JSON snapshots. Do not share between independent processes.
export function durableState(db,key){
 if(!db)return {load:()=>null,save:()=>{}}
 db.exec('CREATE TABLE IF NOT EXISTS durable_state (key TEXT PRIMARY KEY, body TEXT NOT NULL)')
 const read=db.prepare('SELECT body FROM durable_state WHERE key=?')
 const write=db.prepare('INSERT INTO durable_state VALUES(?,?) ON CONFLICT(key) DO UPDATE SET body=excluded.body')
 return {load(){const row=read.get(key);return row?JSON.parse(row.body):null},save(value){write.run(key,JSON.stringify(value))}}
}
