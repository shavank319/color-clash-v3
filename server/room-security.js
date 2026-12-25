import {randomBytes,scryptSync,scrypt,timingSafeEqual} from 'node:crypto'
export function passwordRecord(password){
 if(password==null||password==="")return null
 if(typeof password!=="string"||password.length<4||password.length>64)throw Error("Room password must contain 4–64 characters.")
 const salt=randomBytes(16).toString("hex")
 return {salt,digest:scryptSync(password,salt,32).toString("hex")}
}
export function checkPassword(record,value){
 if(!record)return true
 if(typeof value!=="string"||value.length<4||value.length>64)return false
 try{return timingSafeEqual(Buffer.from(record.digest,"hex"),scryptSync(value,record.salt,32))}catch{return false}
}

// Keep the expensive password KDF off Node's gameplay event loop.
// Bound simultaneous jobs so queued hashes cannot overwhelm a small instance.
let pendingHashes=0
const maxHashes=8
async function derive(value,salt){
 if(pendingHashes>=maxHashes)throw Error("Password service busy. Please retry shortly.")
 pendingHashes++
 try{return await new Promise((resolve,reject)=>scrypt(value,salt,32,(error,result)=>error?reject(error):resolve(result)))}
 finally{pendingHashes--}
}
export async function passwordRecordAsync(password){
 if(password==null||password==="")return null
 if(typeof password!=="string"||password.length<4||password.length>64)throw Error("Room password must contain 4–64 characters.")
 const salt=randomBytes(16).toString("hex")
 return {salt,digest:(await derive(password,salt)).toString("hex")}
}
export async function checkPasswordAsync(record,value){
 if(!record)return true
 if(typeof value!=="string"||value.length<4||value.length>64)return false
 try{return timingSafeEqual(Buffer.from(record.digest,"hex"),await derive(value,record.salt))}catch{return false}
}
