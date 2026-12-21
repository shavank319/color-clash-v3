import {readFile} from 'node:fs';
import {extname} from 'node:path';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
export function serve(req,res){
  const path=req.url.split('?')[0];
  if(path==='/health'){res.end('OK');return}
  const file=['/','/online'].includes(path)?'/index.html':path;
  if(!/^\/(assets\/)?[a-zA-Z0-9_.-]+$/.test(file)||!mime[extname(file)]){res.writeHead(404);res.end();return}
  readFile('dist'+file,(err,data)=>{
    if(err){res.writeHead(404);res.end('Run npm run build first');return}
    res.writeHead(200,{'Content-Type':mime[extname(file)],'X-Content-Type-Options':'nosniff','Cache-Control':file.startsWith('/assets/')?'public,max-age=31536000,immutable':'no-cache'});
    res.end(data);
  });
}
