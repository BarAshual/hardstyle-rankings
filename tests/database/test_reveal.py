"""Synthetic-only Reveal v1 authorization, freeze, and projection tests."""
import unittest
import uuid
import json
import urllib.request

from test_foundation import ADMIN, MEMBER, SECOND, OUTSIDER, call, connect
from test_results import ResultsFixture
import test_http as http


READ = 'get_shared_reveal_results'


class RevealDatabase(ResultsFixture, unittest.TestCase):
    def test_every_pre_reveal_state_denies_members_and_admins(self):
        track = call(ADMIN, 'add_track', self.sid, 'Synthetic song', ['Synthetic artist'])
        other = self.season('Other synthetic season', admin=OUTSIDER, members=())
        for state in ('SETUP', 'VOTING', 'LOCKED', 'REVEAL'):
            if state != 'SETUP':
                call(ADMIN, 'transition_season', self.sid, state)
            for user in (ADMIN, MEMBER, SECOND):
                if state == 'REVEAL':
                    result = call(user, READ, self.sid)
                    self.assertEqual(set(result), {'version', 'tasteAlgorithm', 'seasonId', 'seasonName', 'members', 'tracks', 'viewerEligible'})
                    self.assertEqual(result['version'], 'reveal-v1')
                    self.assertEqual(result['tasteAlgorithm'], 'taste-love-v2')
                    self.assertTrue(result['viewerEligible'])
                    self.assertEqual(len(result['tracks']), 1)
                    self.assertEqual(result['tracks'][0]['id'], str(track))
                    self.assertEqual(result['tracks'][0]['breakdown'], {'PASS': [], 'LIKE': [], 'SUPER_LIKE': []})
                else:
                    self.error('results_not_available', call, user, READ, self.sid)
            self.error('season_membership_required', call, OUTSIDER, READ, self.sid)
            self.error('season_membership_required', call, ADMIN, READ, other)
        with connect() as c:
            for role in ('anon', 'authenticated'):
                self.assertFalse(c.execute("select has_function_privilege(%s, 'public.get_reveal_dataset(uuid)', 'EXECUTE')", (role,)).fetchone()[0])

    def test_lock_freezes_eligible_sets_and_rejects_late_membership(self):
        track = call(ADMIN, 'add_track', self.sid, 'Frozen synthetic', ['Synthetic artist'])
        invitation = call(ADMIN, 'invite_member', self.sid, 'fixture4@example.invalid')
        call(ADMIN, 'transition_season', self.sid, 'VOTING')
        call(MEMBER, 'cast_vote', self.sid, track, 'SUPER_LIKE', 0, uuid.uuid4())
        call(ADMIN, 'transition_season', self.sid, 'LOCKED')
        self.error('membership_closed', call, ADMIN, 'invite_member', self.sid, 'fixture4@example.invalid')
        self.error('membership_closed', call, OUTSIDER, 'accept_invitation', invitation, 'Late member')
        with connect() as c:
            self.assertEqual(c.execute('select count(*) from private.reveal_track_eligibility where season_id=%s', (self.sid,)).fetchone()[0], 1)
            self.assertEqual(c.execute('select count(*) from private.reveal_member_eligibility where season_id=%s', (self.sid,)).fetchone()[0], 3)
        call(ADMIN, 'transition_season', self.sid, 'REVEAL')
        result = call(ADMIN, READ, self.sid)
        self.assertEqual(result['tracks'][0]['breakdown']['SUPER_LIKE'], [MEMBER])
        self.assertEqual({m['id'] for m in result['members']}, {ADMIN, MEMBER, SECOND})


class RevealHTTP(ResultsFixture, unittest.TestCase):
    setUpClass = classmethod(http.DataAPI.setUpClass.__func__)
    token = http.DataAPI.token
    request = http.DataAPI.request

    def test_postgrest_projection_and_raw_table_isolation(self):
        track = call(ADMIN, 'add_track', self.sid, 'HTTP synthetic', ['Synthetic artist'])
        call(ADMIN, 'transition_season', self.sid, 'VOTING')
        call(MEMBER, 'cast_vote', self.sid, track, 'LIKE', 0, uuid.uuid4())
        body = {'p_season': str(self.sid)}
        for state in ('VOTING', 'LOCKED', 'REVEAL'):
            if state != 'VOTING': call(ADMIN, 'transition_season', self.sid, state)
            for user in (ADMIN, MEMBER, SECOND):
                status, result = self.request(user, 'rpc/' + READ, body)
                if state == 'REVEAL':
                    self.assertEqual(status, 200, result)
                    self.assertEqual(result['tracks'][0]['breakdown']['LIKE'], [MEMBER])
                    self.assertNotIn('email', str(result))
                else:
                    self.assertEqual(status, 403, result)
                    self.assertEqual(result['message'], 'results_not_available')
                    self.assertIsNone(result['details'])
                status, rows = self.request(user, 'votes?season_id=eq.' + str(self.sid) + '&user_id=neq.' + user)
                self.assertEqual((status, rows), (200, []))
            self.assertEqual(self.request(OUTSIDER, 'rpc/' + READ, body)[0], 403)
            self.assertIn(self.request(None, 'rpc/' + READ, body)[0], (401, 403))
            # Neither the shared API nor the retired raw-dataset RPC accepts
            # an arbitrary personal-results target, including for admins.
            self.assertNotEqual(self.request(ADMIN, 'rpc/' + READ,
                {'p_season': str(self.sid), 'p_user': MEMBER})[0], 200)
            self.assertNotEqual(self.request(ADMIN, 'rpc/get_reveal_dataset', body)[0], 200)
        request = urllib.request.Request(self.url + 'rpc/' + READ, data=json.dumps(body).encode(), headers={
            'apikey': self.config['ANON_KEY'], 'Authorization': 'Bearer ' + self.token(ADMIN),
            'Content-Type': 'application/json',
        })
        with urllib.request.urlopen(request, timeout=10) as response:
            self.assertIn('no-store', response.headers.get('Cache-Control', ''))
            self.assertEqual(json.loads(response.read())['tracks'][0]['breakdown']['LIKE'], [MEMBER])
