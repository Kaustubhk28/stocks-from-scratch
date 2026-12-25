"""Runs the Lambda job against a simulated S3, so testing it costs nothing."""
import json
import pathlib
import sys

import boto3
from moto import mock_aws

ROOT = pathlib.Path(__file__).parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "aws")]


@mock_aws
def test_lambda_saves_the_same_results(monkeypatch):
    for name, value in {"AWS_DEFAULT_REGION": "us-east-1", "AWS_ACCESS_KEY_ID": "test", "AWS_SECRET_ACCESS_KEY": "test",
                        "BUCKET": "results-test", "RAW_DIR": str(ROOT / "raw")}.items():
        monkeypatch.setenv(name, value)
    import build
    import handler
    monkeypatch.setattr(handler, "build", lambda fresh: build.build())  # Use the numbers already downloaded
    s3 = boto3.client("s3")
    s3.create_bucket(Bucket="results-test")

    reply = handler.handler({}, None)

    saved = json.loads(s3.get_object(Bucket="results-test", Key="results.json")["Body"].read())
    assert reply["companies"] == len(saved["companies"]) == 20
    assert saved == json.loads(json.dumps(build.build()[1]))
