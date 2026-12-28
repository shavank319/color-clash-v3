// Copies the editable release into a clean local clone. No push, merge or deploy.
import {existsSync,cpSync,lstatSync,readdirSync,mkdirSync,realpathSync} from 'node:fs'
import {resolve,join,dirname,relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
const source=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const target=process.argv[2]?resolve(process.argv[2]):null
if(!target||!existsSync(join(target,'.git'))||realpathSync(target)===realpathSync(source))throw Error('Usage: node scripts/prepare-release.mjs PATH_TO_CLEAN_GIT_CLONE')
const git=(...args)=>execFileSync('git',args,{cwd:target,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
const origin=git('remote','get-url','origin')
if(!/^(https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)shavank319\/color-clash-v3(?:\.git)?$/i.test(origin))throw Error('Origin must be your Color Clash repository.')
if(git('status','--porcelain'))throw Error('Clone has uncommitted changes. Use a fresh clean clone.')
const branch=git('branch','--show-current')
if(!/^upgrade\/color-clash-/.test(branch))throw Error('Create and switch to an upgrade/color-clash-* branch before copying.')
const dirs=['src','server','public','scripts','tests']
const files=['.env.example','.gitignore','.npmrc','.oxlintrc.json','package.json','package-lock.json','index.html','offline.jsx','offline-worker.js','standalone.mjs','render-smoke.mjs','vite.config.js','Start-Color-Clash.cmd','README.md','START-HERE.md','DEPLOY.md','ASSET-LICENSES.md','BETA-FIX-09.md','RELEASE-GUIDE.md']
function safeDestination(path){
 const rel=relative(target,path);if(rel.startsWith('..'))throw Error('Unsafe destination')
 let current=target
 for(const part of rel.split(/[\\/]/)){current=join(current,part);if(existsSync(current)&&lstatSync(current).isSymbolicLink())throw Error('Refusing linked destination: '+current)}
}
function copy(path){
 const rel=relative(source,path),out=join(target,rel);safeDestination(out)
 const stat=lstatSync(path)
 if(stat.isSymbolicLink())throw Error('Refusing linked source: '+rel)
 if(stat.isDirectory()){mkdirSync(out,{recursive:true});for(const name of readdirSync(path))copy(join(path,name))}
 else if(stat.isFile()){
  if(/(^|[\\/])(?:node_modules|\.git|\.env(?!\.example)|.*\.sqlite.*|scores\.json.*|manifest\.tmp)(?:$|[\\/])/.test(rel))throw Error('Unexpected private/generated path: '+rel)
  mkdirSync(dirname(out),{recursive:true});cpSync(path,out)
 }
}
for(const name of [...dirs,...files])copy(join(source,name))
console.log('Release copied into '+branch+'. Review git status and git diff. No files deleted, committed or pushed.')
