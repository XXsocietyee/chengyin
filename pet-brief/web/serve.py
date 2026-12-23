import http.server,os,base64,sys
SITE=os.environ.get('SITE','/tmp/proto/proto/run/site'); ME=os.path.dirname(os.path.abspath(__file__))
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=SITE,**k)
    def log_message(s,*a): pass
    def end_headers(s): s.send_header('Cache-Control','no-store'); super().end_headers()
    def do_GET(s):
        p=s.path.split('?')[0]
        if p=='/w.html':
            t=open(SITE+'/index.html',encoding='utf8').read(); c=open(ME+'/clock.js',encoding='utf8').read(); d=open(ME+'/drive.js',encoding='utf8').read()
            b=('<meta charset="utf-8"><script>'+c+'</script>'+t+'<script>'+open(ME+'/plan.js',encoding='utf8').read()+open(ME+'/plan-web.js',encoding='utf8').read()+'</script><script>'+d+'</script>').encode()
            s.send_response(200); s.send_header('Content-Type','text/html;charset=utf-8'); s.send_header('Content-Length',str(len(b))); s.end_headers(); s.wfile.write(b); return
        super().do_GET()
    def do_POST(s):
        n=os.path.basename(s.path); b=s.rfile.read(int(s.headers['Content-Length'])).decode(); open(ME+'/out-'+n,'wb').write(base64.b64decode(b.split(',',1)[1]) if b.startswith('data:') else b.encode()); s.send_response(200); s.end_headers(); s.wfile.write(b'ok')
http.server.ThreadingHTTPServer(('127.0.0.1',8931),H).serve_forever()
