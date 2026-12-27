import json
from http import HTTPStatus
from typing import Any

import httpx
import pytest

from app.config import Settings
from app.llm.base import AllowanceExhausted, MalformedReply, Usage
from app.llm.cloudflare import CloudflareWorkersAIProvider
from app.rag.schema import TriageResult

ACCOUNT = "account-id"
BEARER = "fixture-bearer"
MODEL = "@cf/vendor/model"
MISTRAL = Settings.model_fields["llm_model"].default
GEMMA = Settings.GEMMA_4
TIMEOUT_SECONDS = 8.0
ANSWER = {"kind": "unclear", "explanation": "¿Qué pasó?", "grounds": [], "related": []}
PROMPT_TOKENS = 1200
COMPLETION_TOKENS = 150
NEURONS = 12.5
RATE_LIMITED_CODE = 3040
USAGE = {"prompt_tokens": PROMPT_TOKENS, "completion_tokens": COMPLETION_TOKENS, "neurons": NEURONS}


def provider(
    result: dict[str, Any],
    seen: list[httpx.Request],
    status: HTTPStatus = HTTPStatus.OK,
    error_code: int | None = None,
    model: str = MODEL,
) -> CloudflareWorkersAIProvider:
    errors = [] if error_code is None else [{"code": error_code, "message": "refused"}]

    def reply(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        body = {"success": status == HTTPStatus.OK, "result": result, "errors": errors}
        return httpx.Response(status, json=body)

    client = httpx.Client(transport=httpx.MockTransport(reply))
    return CloudflareWorkersAIProvider(ACCOUNT, BEARER, model, TIMEOUT_SECONDS, client=client)


@pytest.mark.parametrize(
    "result",
    [
        {"response": ANSWER, "usage": USAGE},
        {"response": json.dumps(ANSWER), "usage": USAGE},
        {"choices": [{"message": {"content": json.dumps(ANSWER)}}], "usage": USAGE},
    ],
    ids=["json-mode-object", "json-mode-string", "chat-completion"],
)
def test_the_reply_is_parsed_with_its_token_usage(result: dict[str, Any]) -> None:
    seen: list[httpx.Request] = []

    data, usage = provider(result, seen).generate_structured("system", "user", TriageResult)

    assert (data, usage) == (ANSWER, Usage(PROMPT_TOKENS, COMPLETION_TOKENS, NEURONS))
    sent = json.loads(seen[0].content)
    assert seen[0].url.path.endswith(f"/accounts/{ACCOUNT}/ai/run/{MODEL}")
    assert seen[0].headers["Authorization"] == f"Bearer {BEARER}"
    assert [m["content"] for m in sent["messages"]] == ["system", "user"]
    assert sent["response_format"]["json_schema"] == TriageResult.model_json_schema()


@pytest.mark.parametrize("content", ["Claro, aquí va:", "[1, 2]"], ids=["prose", "json-list"])
def test_a_reply_that_is_not_a_json_object_raises_with_what_it_cost(content: str) -> None:
    with pytest.raises(MalformedReply) as raised:
        provider({"response": content, "usage": USAGE}, []).generate_structured(
            "system", "user", TriageResult
        )

    assert raised.value.usage == Usage(PROMPT_TOKENS, COMPLETION_TOKENS, NEURONS)


@pytest.mark.parametrize(
    ("missing", "configured"),
    [
        (None, True),
        ("cloudflare_account_id", False),
        ("cloudflare_api_token", False),
        ("llm_model", True),
    ],
    ids=["configured", "no-account", "no-token", "default-model"],
)
def test_the_provider_exists_only_when_fully_configured(
    missing: str | None, configured: bool
) -> None:
    values: dict[str, Any] = {
        "cloudflare_account_id": ACCOUNT,
        "cloudflare_api_token": BEARER,
        "llm_model": MODEL,
    }
    present = {k: v for k, v in values.items() if k != missing}
    settings = Settings(**present)

    assert (
        isinstance(CloudflareWorkersAIProvider.from_settings(settings), CloudflareWorkersAIProvider)
        is configured
    )


@pytest.mark.parametrize(
    ("error_code", "raised"),
    [
        (CloudflareWorkersAIProvider.ALLOWANCE_EXHAUSTED_CODE, AllowanceExhausted),
        (RATE_LIMITED_CODE, httpx.HTTPStatusError),
    ],
    ids=["daily-allowance-spent", "other-throttling"],
)
def test_only_a_spent_daily_allowance_is_told_apart(
    error_code: int, raised: type[Exception]
) -> None:
    refused = provider({}, [], HTTPStatus.TOO_MANY_REQUESTS, error_code)

    with pytest.raises(raised):
        refused.generate_structured("system", "user", TriageResult)


@pytest.mark.parametrize(
    ("model", "extra"),
    [(MISTRAL, {}), (GEMMA, CloudflareWorkersAIProvider.NO_THINKING)],
    ids=["mistral-unchanged", "gemma-4-without-thinking"],
)
def test_only_gemma_4_is_asked_not_to_think(model: str, extra: dict[str, Any]) -> None:
    seen: list[httpx.Request] = []

    provider({"response": ANSWER, "usage": USAGE}, seen, model=model).generate_structured(
        "system", "user", TriageResult
    )

    sent = json.loads(seen[0].content)
    assert set(sent) == {"messages", "response_format", "max_tokens", "temperature", *extra}
    assert {k: sent[k] for k in extra} == extra
