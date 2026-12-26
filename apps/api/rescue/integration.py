"""External contracts. Isolated evaluator is intentionally fail-closed pending verified wire schemas."""

import os

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, SecretStr

from .store import DEMO

router = APIRouter()


class EvaluationStart(BaseModel):
    model_config = ConfigDict(extra="forbid")
    awb: str = Field(min_length=1, max_length=80)
    tms_api_key: SecretStr = Field(min_length=1, max_length=2048)


class EvaluationTurn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=1600)


class EvaluationReplies(BaseModel):
    messages: list[EvaluationTurn]


class EvaluationConversation(EvaluationReplies):
    conversation_id: str


def check_eval():
    if os.getenv("ENABLE_EVAL", "").lower() != "true" or DEMO:
        raise HTTPException(404, "Not found")


if os.getenv("ENABLE_EVAL", "").lower() == "true" and not DEMO:

    @router.post("/api/eval/conversations", response_model=EvaluationConversation)
    def begin(body: EvaluationStart):
        check_eval()
        raise HTTPException(503, "TMS contract has not been verified. No request was sent.")

    @router.post("/api/eval/conversations/{id}/messages", response_model=EvaluationReplies)
    def turn(id: str, body: EvaluationTurn):
        check_eval()
        raise HTTPException(503, "TMS contract has not been verified. No request was sent.")
