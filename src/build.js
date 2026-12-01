const fs=require('fs');const es=require('/opt/npm-tools/node_modules/esbuild');
let s=fs.readFileSync(process.argv[2],'utf8');let n=0;
s=s.replace(/<script>([\s\S]*?)<\/script>/g,(m,code)=>{const r=es.transformSync(code,{target:'es2017',loader:'js',charset:'utf8',legalComments:'none'});n++;return '<script>'+r.code.replace(/<\/script/gi,'<\\/script')+'</script>'});
fs.writeFileSync(process.argv[2],s);console.log('scripts',n);
