"""Подготовка локальных файлов стендов. Не добавляйте run в Git."""
from pathlib import Path
from secrets import token_hex
import json

root=Path(__file__).resolve().parent
run=root/'run'
if not run.exists():
    run.mkdir(mode=0o700)
    values={name:token_hex(16) for name in ('DB','APP','CLIENT','IDENTITY','REPL','PASSWORD')}
    for template in (root/'templates').iterdir():
        if not template.is_file():
            continue
        data=template.read_text(encoding='utf8')
        for key,value in values.items():
            data=data.replace('@@'+key+'@@',value)
        (run/template.name).write_text(data,encoding='utf8',newline='\n')
realm=json.loads((run/'realm.json').read_text(encoding='utf8'))
print('student / manager:',realm['users'][0]['credentials'][0]['value'])
