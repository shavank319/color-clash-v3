import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto'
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
