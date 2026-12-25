"""The same job as build.py, run by AWS Lambda. It saves the results to a private S3 bucket."""
import json
import os

import boto3

os.environ.setdefault("RAW_DIR", "/tmp/raw")  # The only folder Lambda can write to
from build import build  # noqa: E402


def handler(event, context):
    _, results = build(fresh=True)
    boto3.client("s3").put_object(
        Bucket=os.environ["BUCKET"], Key="results.json",
        Body=json.dumps(results, separators=(",", ":")).encode(), ContentType="application/json",
    )
    return {"companies": len(results["companies"]), "newest_report": results["newest"]}
