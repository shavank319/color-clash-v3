// Explicit, opt-in account preference sync. No access keys, audio permissions,
// local profile XP or arbitrary object properties are accepted from the client.
const choices={theme:["lagoon","ember","orchid","midnight","emerald","violet","Neon","Galaxy","Lava","Frost","Royal","Cyber","Ocean","sunset"],quality:["low","medium","high","ultra"],skin:["classic","prism","ink","foil","holo"],language:["en","hi"],avatar:["","🐯","🦊","🐼","👾","🦉","🦁","🐳","🐸","🦄","🐙","🦋","🦖"]}
export function sanitizePreferences(value){
 const p={}
 for(const [k,options] of Object.entries(choices))if(options.includes(value?.[k]))p[k]=value[k]
 for(const k of ["sound","music","motion","haptics","announcements","colorblind","dataSaver"])if(typeof value?.[k]==="boolean")p[k]=value[k]
 for(const k of ["sfxVolume","musicVolume"])if(Number.isFinite(value?.[k]))p[k]=Math.min(1,Math.max(0,value[k]))
 return p
}
export function syncStore(db){
 db.exec("CREATE TABLE IF NOT EXISTS preferences(handle TEXT PRIMARY KEY,body TEXT NOT NULL,updated INTEGER NOT NULL)")
 return {save:(h,data)=>{db.prepare("INSERT INTO preferences VALUES(?,?,?) ON CONFLICT(handle) DO UPDATE SET body=excluded.body,updated=excluded.updated").run(h,JSON.stringify(sanitizePreferences(data)),Date.now())},load:h=>{const r=db.prepare("SELECT body,updated FROM preferences WHERE handle=?").get(h);return r?{prefs:JSON.parse(r.body),updated:r.updated}:null}}
}
