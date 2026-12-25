-- Signs everyone out: every browser session, agent grant and unused code. Deleting the user row
-- cascades to sessions, consents and access and refresh tokens; an access token already handed out
-- is refused because its user is gone.
-- hub_account is kept: it is how the next sign-in finds the same threads.
DELETE FROM verification;
DELETE FROM user;
