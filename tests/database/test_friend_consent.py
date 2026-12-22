"""Synthetic-only mutual export-consent boundary checks."""
import unittest

from test_foundation import ADMIN, MEMBER, SECOND, OUTSIDER, call, connect
from test_results import ResultsFixture


class FriendConsentDatabase(ResultsFixture, unittest.TestCase):
    def test_default_off_withdrawal_season_scope_and_pre_reveal_denial(self):
        other = self.season('Consent other season', admin=OUTSIDER, members=())
        self.error('results_not_available', call, ADMIN, 'get_friend_share_consents', self.sid)
        self.error('results_not_available', call, MEMBER, 'set_friend_share_consent', self.sid, True)
        self.error('season_membership_required', call, OUTSIDER, 'set_friend_share_consent', self.sid, True)
        self.reveal()
        self.assertEqual(call(ADMIN, 'get_friend_share_consents', self.sid), [])
        self.assertTrue(call(ADMIN, 'set_friend_share_consent', self.sid, True))
        self.assertEqual(call(MEMBER, 'get_friend_share_consents', self.sid), [ADMIN])
        self.assertTrue(call(MEMBER, 'set_friend_share_consent', self.sid, True))
        self.assertEqual(set(call(SECOND, 'get_friend_share_consents', self.sid)), {ADMIN, MEMBER})
        self.assertFalse(call(MEMBER, 'set_friend_share_consent', self.sid, False))
        self.assertEqual(call(ADMIN, 'get_friend_share_consents', self.sid), [ADMIN])
        self.error('season_membership_required', call, ADMIN, 'get_friend_share_consents', other)
        with connect() as c:
            for role in ('anon', 'authenticated'):
                self.assertFalse(c.execute("select has_table_privilege(%s,'private.friend_share_consents','SELECT')", (role,)).fetchone()[0])
