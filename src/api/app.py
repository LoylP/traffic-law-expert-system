import json
import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.append(str(ROOT_DIR))

from src.kg.hybrid_search import LegalRetriever
from src.kg.llm_processor import GeminiQueryProcessor
from src.db.history_store import QueryHistoryDB
from src.extract.legal_corpus_builder import canonical_citation_id
from src.extract.vehicle_mapping import detect_vehicle
from src.reasoning.kb_report import kb_stats
from src.reasoning.knowledge_base import KnowledgeBase
from src.reasoning.llm_client import LLMClient
from src.reasoning.pipeline import ConsultOptions, ConsultOutcome, ExpertPipeline
from src.reasoning.schema import ConsultResult


BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"
KG_DIR = DATA_DIR / "kg"
STRUCTURED_DIR = DATA_DIR / "structured"
DB_DIR = DATA_DIR / "db"

KG_NODES_FILE = KG_DIR / "kg_nodes.jsonl"
EMB_CACHE_DIR = KG_DIR / "embedding_cache"
AMENDMENT_MAP_FILE = STRUCTURED_DIR / "amendment_map.json"
SQLITE_DB_FILE = DB_DIR / "query_history.db"


def load_amendment_map(amendment_path: Path) -> Dict[str, Any]:
    if not amendment_path.exists():
        return {}

    with open(amendment_path, "r", encoding="utf-8") as f:
        amendment_map = json.load(f)

    normalized_amendment_map = {
        canonical_citation_id(k): v for k, v in amendment_map.items()
    }
    return normalized_amendment_map


def enrich_result(result: Dict[str, Any], amendment_map: Dict[str, Any]) -> Dict[str, Any]:
    """
    Bổ sung amendment info vào raw result trước khi trả về API.
    """
    result = dict(result)
    node = dict(result.get("raw_node", {}))

    citation_id = node.get("citation_id")
    amendments = (
        amendment_map.get(canonical_citation_id(citation_id), []) if citation_id else []
    )

    node["amendments"] = amendments
    result["raw_node"] = node
    result["vehicle_class"] = node.get("vehicle_class")
    return result


class HybridSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, description="Câu truy vấn gốc")
    top_k: int = Field(5, ge=1, le=20, description="Số kết quả muốn lấy")
    alpha: float = Field(0.5, ge=0.0, le=1.0, description="Trọng số BM25")


class LLMSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, description="Câu truy vấn gốc")
    alpha: float = Field(0.5, ge=0.0, le=1.0, description="Trọng số BM25")


class ConsultRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000, description="Mô tả vụ việc")
    session_id: Optional[str] = Field(None, max_length=64)
    use_llm_extractor: bool = True


class SearchResponse(BaseModel):
    success: bool
    api_type: str
    original_query: str
    processed_query: Optional[str] = None
    vehicle_type: Optional[str] = None
    vehicle_class: Optional[str] = None
    expand_queries: Optional[List[str]] = None
    top_k: int
    results: Optional[List[Dict[str, Any]]] = None
    best_result: Optional[Dict[str, Any]] = None


class HistoryResponse(BaseModel):
    success: bool
    total: int
    items: List[Dict[str, Any]]


class ClientConfig(BaseModel):
    allow_history_delete: bool


class DeleteHistoryResponse(BaseModel):
    success: bool
    deleted: int


def history_delete_allowed() -> bool:
    """Deleting history is off unless ALLOW_HISTORY_DELETE is set (the API has no login)."""
    return os.getenv("ALLOW_HISTORY_DELETE", "false").strip().lower() in {"1", "true", "yes"}


def require_history_delete() -> None:
    if not history_delete_allowed():
        raise HTTPException(status_code=403, detail="Máy chủ không cho phép xoá lịch sử")


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("🚀 Đang khởi tạo FastAPI app...")
    load_dotenv()

    if not KG_NODES_FILE.exists():
        raise FileNotFoundError(f"Không tìm thấy file KG: {KG_NODES_FILE}")

    retriever = LegalRetriever(KG_NODES_FILE, EMB_CACHE_DIR)
    llm_client = LLMClient()
    llm_engine = GeminiQueryProcessor(llm_client)
    pipeline = ExpertPipeline(retriever=retriever, llm_client=llm_client)
    amendment_map = load_amendment_map(AMENDMENT_MAP_FILE)
    history_db = QueryHistoryDB(SQLITE_DB_FILE)

    app.state.retriever = retriever
    app.state.llm_engine = llm_engine
    app.state.pipeline = pipeline
    app.state.amendment_map = amendment_map
    app.state.history_db = history_db

    print("FastAPI app sẵn sàng.")
    yield
    print("Đóng FastAPI app...")


app = FastAPI(
    title="Traffic Law Search API",
    version="1.0.0",
    description="API tra cứu luật giao thông bằng hybrid search và LLM + hybrid search",
    lifespan=lifespan,
)

# CORS cho phép frontend truy cập từ máy khác (dev)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {
        "message": "Traffic Law Search API is running",
        "docs": "/docs"
    }


@app.get("/config", response_model=ClientConfig)
def client_config():
    return ClientConfig(allow_history_delete=history_delete_allowed())


@app.post("/search/hybrid", response_model=SearchResponse)
def search_hybrid(payload: HybridSearchRequest):
    try:
        retriever: LegalRetriever = app.state.retriever
        amendment_map: Dict[str, Any] = app.state.amendment_map
        history_db: QueryHistoryDB = app.state.history_db

        raw_results = retriever.search(
            query=payload.query,
            top_k=payload.top_k,
            alpha=payload.alpha
        )

        results = [enrich_result(r, amendment_map) for r in raw_results]

        history_db.insert_history(
            api_type="hybrid",
            original_query=payload.query,
            processed_query=None,
            top_k=payload.top_k,
            results=results
        )

        return SearchResponse(
            success=True,
            api_type="hybrid",
            original_query=payload.query,
            processed_query=None,
            top_k=payload.top_k,
            results=results
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi hybrid search: {str(e)}")


@app.post("/search/llm", response_model=SearchResponse)
def search_llm(payload: LLMSearchRequest):
    try:
        retriever: LegalRetriever = app.state.retriever
        llm_engine: GeminiQueryProcessor = app.state.llm_engine
        amendment_map: Dict[str, Any] = app.state.amendment_map
        history_db: QueryHistoryDB = app.state.history_db

        refined_data = llm_engine.rewrite(payload.query)
        refined_query = refined_data.get("rewritten_query", payload.query)
        vehicle_type = refined_data.get("vehicle_type")
        vehicle_class = detect_vehicle(vehicle_type or "")
        expand_queries = refined_data.get("expand_query", [refined_query])

        # Search nhiều candidate để LLM chọn
        all_results = []
        for eq in expand_queries:
            res = retriever.search(
                eq,
                top_k=10,
                alpha=payload.alpha,
                vehicle_type=vehicle_type
            )
            all_results.extend(res)

        # Remove duplicates, giữ score tốt nhất
        unique_results = {}
        for res in all_results:
            vid = res["violation_id"]
            if vid not in unique_results or res["scores"]["hybrid"] > unique_results[vid]["scores"]["hybrid"]:
                unique_results[vid] = res

        candidate_results = list(unique_results.values())
        candidate_results.sort(key=lambda x: x["scores"]["hybrid"], reverse=True)
        candidate_results = candidate_results[:10]

        # LLM chọn best
        best_result = None
        if candidate_results:
            best_result = llm_engine.select_best_result(payload.query, candidate_results)

            if best_result:
                best_result = enrich_result(best_result, amendment_map)

        # Lưu history: chỉ lưu best_result cho gọn
        history_db.insert_history(
            api_type="llm",
            original_query=payload.query,
            processed_query=refined_query,
            top_k=1 if best_result else 0,
            results=[best_result] if best_result else []
        )

        return SearchResponse(
            success=True,
            api_type="llm",
            original_query=payload.query,
            processed_query=refined_query,
            vehicle_type=vehicle_type,
            vehicle_class=(
                best_result.get("raw_node", {}).get("vehicle_class")
                if best_result
                else vehicle_class
            ),
            expand_queries=expand_queries,
            top_k=1 if best_result else 0,
            results=None,
            best_result=best_result
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi llm search: {str(e)}")


def consult_history_record(outcome: ConsultOutcome) -> Dict[str, Any]:
    result = outcome.result
    return {
        "session_id": result.session_id,
        "status": result.status,
        "facts": result.facts.model_dump(mode="json"),
        "violations": [v.citation_id for v in result.violations],
        "total_recommended_fine": result.total_recommended_fine,
        "trace": [step.model_dump(mode="json") for step in result.explanation.chain],
        "answer_text": result.answer_text,
        "extractor": outcome.extractor,
        "writer": outcome.writer,
        "llm_calls": outcome.llm_calls,
        "warnings": outcome.warnings,
        "latency_ms": result.latency_ms,
        # Full response, so the web app can reopen the case read-only.
        "result": result.model_dump(mode="json"),
    }


@app.post("/consult", response_model=ConsultResult)
def consult(payload: ConsultRequest):
    try:
        pipeline: ExpertPipeline = app.state.pipeline
        history_db: QueryHistoryDB = app.state.history_db

        outcome = pipeline.consult_detailed(
            payload.message,
            session_id=payload.session_id,
            options=ConsultOptions(use_llm_extractor=payload.use_llm_extractor),
        )
        history_db.insert_history(
            api_type="consult",
            original_query=payload.message,
            processed_query=None,
            top_k=len(outcome.result.violations),
            results=[consult_history_record(outcome)],
        )
        return outcome.result

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi tư vấn: {str(e)}")


def knowledge_label_map(kb: KnowledgeBase) -> Dict[str, str]:
    """ID -> Vietnamese label for every ontology item, act and circumstance."""
    labels = {
        item["id"]: item["label"]
        for group in kb.ontology.values()
        if isinstance(group, list)
        for item in group
        if isinstance(item, dict) and "id" in item and "label" in item
    }
    for items in (kb.acts, kb.circumstances):
        labels.update({item_id: item["label"] for item_id, item in items.items()})
    # The clarification questions word the vehicle classes the way users say them.
    for rule in kb.rules:
        if rule.then.get("ask_field") == "vehicle_class" and rule.then.get("options"):
            labels.update({o["value"]: o["label"] for o in rule.then["options"]})
    return labels


@app.get("/knowledge/labels")
def knowledge_labels():
    try:
        pipeline: ExpertPipeline = app.state.pipeline
        return {"labels": knowledge_label_map(pipeline.kb)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi lấy nhãn tri thức: {str(e)}")


@app.get("/knowledge/stats")
def knowledge_stats():
    try:
        return kb_stats()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi thống kê tri thức: {str(e)}")


@app.get("/history", response_model=HistoryResponse)
def get_all_history(
    limit: int = Query(20, ge=1, le=200),
    offset: int = Query(0, ge=0)
):
    try:
        history_db: QueryHistoryDB = app.state.history_db
        items = history_db.get_history(limit=limit, offset=offset)

        return HistoryResponse(
            success=True,
            total=len(items),
            items=items
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi lấy lịch sử: {str(e)}")


@app.get("/history/hybrid", response_model=HistoryResponse)
def get_hybrid_history(
    limit: int = Query(20, ge=1, le=200),
    offset: int = Query(0, ge=0)
):
    try:
        history_db: QueryHistoryDB = app.state.history_db
        items = history_db.get_history(api_type="hybrid", limit=limit, offset=offset)

        return HistoryResponse(
            success=True,
            total=len(items),
            items=items
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi lấy lịch sử hybrid: {str(e)}")


@app.get("/history/llm", response_model=HistoryResponse)
def get_llm_history(
    limit: int = Query(20, ge=1, le=200),
    offset: int = Query(0, ge=0)
):
    try:
        history_db: QueryHistoryDB = app.state.history_db
        items = history_db.get_history(api_type="llm", limit=limit, offset=offset)

        return HistoryResponse(
            success=True,
            total=len(items),
            items=items
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi lấy lịch sử llm: {str(e)}")


@app.delete("/history/sessions", response_model=DeleteHistoryResponse)
def delete_all_sessions():
    require_history_delete()
    try:
        history_db: QueryHistoryDB = app.state.history_db
        return DeleteHistoryResponse(success=True, deleted=history_db.delete_consult_sessions())
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi xoá lịch sử: {str(e)}")


@app.delete("/history/sessions/{session_id}", response_model=DeleteHistoryResponse)
def delete_session(session_id: str):
    require_history_delete()
    try:
        history_db: QueryHistoryDB = app.state.history_db
        deleted = history_db.delete_consult_session(session_id)
        return DeleteHistoryResponse(success=True, deleted=deleted)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi xoá phiên: {str(e)}")


@app.get("/history/{history_id}")
def get_history_detail(history_id: int):
    try:
        history_db: QueryHistoryDB = app.state.history_db
        item = history_db.get_by_id(history_id)

        if not item:
            raise HTTPException(status_code=404, detail="Không tìm thấy lịch sử truy vấn")

        return {
            "success": True,
            "item": item
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi lấy chi tiết lịch sử: {str(e)}")
    
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("src.api.app:app", host="0.0.0.0", port=8000, reload=True)