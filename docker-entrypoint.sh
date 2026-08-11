#!/bin/sh
# Applies any pending database migrations, then starts the server. Running this
# on boot keeps a deploy to a single step; if the migration fails the container
# exits rather than serving against a schema it does not match.
set -e

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
	echo "applying database migrations..."
	node scripts/migrate.mjs
fi

exec "$@"
