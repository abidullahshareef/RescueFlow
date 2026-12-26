"""Exercise the private startup configuration outside the demo test interpreter."""

import os
import subprocess
import sys
from pathlib import Path
from secrets import token_hex


def test_private_boundaries(tmp_path):
    root = Path(__file__).resolve().parents[1]
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith("RESCUE_") and key not in {"REDIS_URL", "DATABASE_URL", "ENABLE_EVAL"}
    }
    env.update(
        DATABASE_URL=f"sqlite:///{tmp_path}/private.db",
        RESCUE_ORIGIN="https://staff.example.invalid",
        RESCUE_SECRET=token_hex(32),
        RESCUE_WORKER="external",
        ENABLE_EVAL="true",
    )
    for args in (["-m", "alembic", "upgrade", "head"], ["-c", CHECK]):
        subprocess.run([sys.executable, *args], cwd=root, env=env, check=True, timeout=60)


CHECK = """
from secrets import token_hex
from fastapi.testclient import TestClient
from rescue.main import app
from rescue import store, intake, security

origin = 'https://staff.example.invalid'
with TestClient(app,base_url=origin+'/api/v1/',headers={'Origin':origin}) as c:
    assert c.get('config').json()=={'demo':False,'user':None}
    assert c.post('demo',json={'role':'admin'}).status_code==404
    assert c.get('shipments').status_code==401
    staff = {'email':'admin@example.invalid','password':token_hex(24)}
    with store.session(True) as s:
        s.add(store.User(name='QA',role='admin',email=staff['email'],
                         password=security.password_hasher.hash(staff['password'])))
        s.add(store.Brand(name='Pilot', languages=['English'],actions=[],reminder=False))
    assert c.post('login',json=staff,headers={'Origin':'https://other.invalid'}).status_code==403
    result=c.post('login',json=staff)
    assert result.status_code==200
    assert all(flag in result.headers['set-cookie'] for flag in ('Secure','HttpOnly','SameSite=strict'))
    assert c.get('shipments').json()['total']==0
    event={'awb':'TST9001','source_id':'private-check','language':'English',
           'reason':'Customer unreachable','brand':'Pilot'}
    result=c.post('events/ndr',json=event)
    assert result.status_code==200
    cid=result.json()['conversation_id']
    assert c.get('customer/'+cid).status_code==403
    with store.session(True) as s:
        raw=intake.issue(s,cid)
    assert c.post('customer/session',json={'token':raw}).status_code==200
    assert c.post('customer/session',json={'token':raw}).status_code==410
    d=c.get('customer/'+cid).json()
    assert d['awb'].endswith('9001') and 'TST' not in d['awb']
    assert all(not d[k] for k in ['operations','timeline','suggestion'])
    key=token_hex(16)
    result=c.post(origin+'/api/eval/conversations',json={'awb':event['awb'],'tms_api_key':key})
    assert result.status_code==503 and key not in result.text
    assert c.post('logout',json={}).is_success
    assert c.get('me').status_code==401
"""
