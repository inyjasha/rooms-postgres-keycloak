#!/bin/sh
set -e
psql -v ON_ERROR_STOP=1 -U postgres -d rooms <<'SQL'
CREATE ROLE repl LOGIN REPLICATION PASSWORD '@@REPL@@';
CREATE ROLE booking LOGIN PASSWORD '@@APP@@';
CREATE TABLE bookings(id uuid PRIMARY KEY, room text, slot text, owner_id text NOT NULL, UNIQUE(room,slot));
GRANT SELECT, INSERT, DELETE ON bookings TO booking;
CREATE ROLE identity_app LOGIN PASSWORD '@@IDENTITY@@';
CREATE DATABASE identity_db OWNER identity_app;
SQL
echo "host replication repl all scram-sha-256" >> "$PGDATA/pg_hba.conf"
