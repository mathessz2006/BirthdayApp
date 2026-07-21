let cookie = '';
async function req(path, opts={}){
  opts.method = opts.method || 'GET';
  opts.headers = opts.headers || {};
  if(opts.body && typeof opts.body === 'object'){
    opts.body = JSON.stringify(opts.body);
    opts.headers['Content-Type'] = 'application/json';
  }
  if(cookie) opts.headers['Cookie'] = cookie;
  const res = await fetch('http://localhost:4000'+path, opts);
  const set = res.headers.get('set-cookie');
  if(set) cookie = set.split(';')[0];
  const text = await res.text();
  console.log('===', path, res.status);
  try{ console.log(JSON.parse(text)); }catch(e){ console.log(text); }
  return {res, text};
}

(async function(){
  await req('/api/signup', { method:'POST', body: { name:'Test User', email:'test+ai@example.com', password:'password123' } });
  await req('/api/login', { method:'POST', body: { email:'test+ai@example.com', password:'password123' } });
  await req('/api/refresh', { method:'POST' });
  await req('/api/me');
  await req('/api/ai', { method:'POST', body: { prompt:'Say hello in two words' } });
})();
