"""Python 3. Проверка на пустом стенде или после успешного завершения теста."""
import json, sys, re, html
from urllib.request import build_opener, HTTPCookieProcessor, Request
from urllib.parse import urlencode
from urllib.error import HTTPError

mode=sys.argv[1]
origin='http://localhost:'+('8081' if mode=='pg' else '8082')
url=origin+'/api/bookings'
slot=dict(room='301',slot='09:30')

def client(name=None):
    jar=HTTPCookieProcessor()
    c=build_opener(jar)
    if name:
        page=c.open(origin+'/api/login',timeout=15).read().decode()
        # Браузеры считают localhost доверенным. urllib пропускает Secure на HTTP.
        for cookie in jar.cookiejar:
            if cookie.domain=="localhost.local":
                cookie.secure=False
        action=html.unescape(re.search(r'<form[^>]+action="([^"]+)"',page)[1])
        assert action.startswith(origin+'/realms/rooms/')
        data=urlencode(dict(username=name,password='@@PASSWORD@@',credentialId='')).encode()
        with c.open(action,data,timeout=20) as result:
            assert result.url==origin+'/',result.url.split('?')[0]
    return c

def check(c,method='GET',expected=200,body=None):
    req=Request(url,method=method,headers={'Origin':origin,'Content-Type':'application/json'},
                data=json.dumps(body).encode() if body else None)
    try:
        r=c.open(req,timeout=15)
    except HTTPError as e:
        r=e
    print(method,r.code)
    assert r.code==expected,(r.code,expected)
    return json.load(r) if r.code in (200,201) else None

if mode=='auth':
    check(client(),expected=401)
    a,b=client('student'),client('manager')
    assert not check(a)['manager'] and check(b)['manager']
    row=check(b,'POST',201,slot)
    check(a,'DELETE',403,row)
    check(b,'DELETE',204,row)
    row=check(a,'POST',201,slot)
    check(b,'DELETE',204,row)
elif mode=='pg':
    a=client()
    print(check(a)['host'])
    row=check(a,'POST',201,slot)
    print(row)
    check(a,'POST',409,slot)
    if '--keep' not in sys.argv:
        check(a,'DELETE',204,row)
else:
    raise ValueError('pg or auth')
