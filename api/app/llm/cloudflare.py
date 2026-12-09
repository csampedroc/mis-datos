"""Cloudflare Workers AI over its REST API, asking for JSON that follows the schema."""

import json
from http import HTTPStatus
from typing import Any

import httpx
from pydantic import BaseModel

from app.config import Settings
from app.llm.base import AllowanceExhausted, MalformedReply, Usage

RUN_URL = "https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/{model}"
MAX_OUTPUT_TOKENS = 1024
TEMPERATURE = 0.2
ALLOWANCE_EXHAUSTED_CODE = 4006


def _allowance_exhausted(response: httpx.Response) -> bool:
    if response.status_code != HTTPStatus.TOO_MANY_REQUESTS:
        return False
    try:
        errors = response.json().get("errors") or []
    except ValueError:
        return False
    return any(e.get("code") == ALLOWANCE_EXHAUSTED_CODE for e in errors)


def _content(result: dict[str, Any]) -> Any:
    if "response" in result:
        return result["response"]
    return result["choices"][0]["message"]["content"]


class CloudflareWorkersAIProvider:
    def __init__(
        self,
        account_id: str,
        token: str,
        model: str,
        timeout: float,
        client: httpx.Client | None = None,
    ) -> None:
        self._url = RUN_URL.format(account=account_id, model=model)
        self._headers = {"Authorization": f"Bearer {token}"}
        self._timeout = timeout
        self._client = client or httpx.Client()

    def generate_structured(
        self, system: str, user: str, schema: type[BaseModel]
    ) -> tuple[dict[str, Any], Usage]:
        """The parsed reply and its usage; MalformedReply when it is not a JSON object."""
        body = {
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            "response_format": {"type": "json_schema", "json_schema": schema.model_json_schema()},
            "max_tokens": MAX_OUTPUT_TOKENS,
            "temperature": TEMPERATURE,
        }
        response = self._client.post(
            self._url, headers=self._headers, json=body, timeout=self._timeout
        )
        if _allowance_exhausted(response):
            raise AllowanceExhausted
        response.raise_for_status()
        result = response.json()["result"]
        reported = result.get("usage", {})
        usage = Usage(
            reported.get("prompt_tokens", 0),
            reported.get("completion_tokens", 0),
            reported.get("neurons"),
        )
        content = _content(result)
        try:
            data = json.loads(content) if isinstance(content, str) else content
        except json.JSONDecodeError as error:
            raise MalformedReply(usage) from error
        if not isinstance(data, dict):
            raise MalformedReply(usage)
        return data, usage


def configured_provider(settings: Settings) -> CloudflareWorkersAIProvider | None:
    """Workers AI when its account, token and model are all set; otherwise no provider."""
    account, token, model = (
        settings.cloudflare_account_id,
        settings.cloudflare_api_token,
        settings.llm_model,
    )
    if not (account and token and model):
        return None
    return CloudflareWorkersAIProvider(
        account, token.get_secret_value(), model, settings.llm_timeout_seconds
    )
