"""Les tests ont leur propre base : celle des vrais sets n'est jamais touchée."""

import uuid

import psycopg
import pytest
from fastapi.testclient import TestClient

from app.adapters.db import Database
from tests.conftest import DEV_DATABASE_URL, TEST_DATABASE, requires_services

pytestmark = requires_services


@pytest.mark.anyio
async def test_queries_go_to_the_test_database(db: Database) -> None:
    row = await db.fetch_one("SELECT current_database() AS name")
    assert row is not None
    assert row["name"] == TEST_DATABASE
    assert TEST_DATABASE.endswith("_test")


def test_rows_written_by_tests_stay_out_of_the_dev_database(client: TestClient, user_id: uuid.UUID) -> None:
    assert client.app.state.settings.database_url.endswith(f"/{TEST_DATABASE}")
    with psycopg.connect(DEV_DATABASE_URL) as conn:
        assert conn.execute("SELECT count(*) FROM app_user WHERE id = %s", (user_id,)).fetchone() == (0,)
