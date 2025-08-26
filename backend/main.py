import json
import asyncio
import os
from pathlib import Path
from typing import List, Dict, Optional
from datetime import datetime

import httpx
import google.generativeai as genai
from fastapi import FastAPI, Query, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# --- 환경 변수에서 API 키 로드 ---
OPENDART_API_KEY = os.environ.get("OPENDART_API_KEY")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")

# API 키 유효성 검사
if not OPENDART_API_KEY:
    raise ValueError("OPENDART_API_KEY 환경 변수가 설정되지 않았습니다.")
if not GEMINI_API_KEY:
    raise ValueError("GEMINI_API_KEY 환경 변수가 설정되지 않았습니다.")

# --- 기본 설정 ---
app = FastAPI()
OPENDART_API_URL = "https://opendart.fss.or.kr/api/fnlttSinglAcnt.json"

# Gemini API 설정
genai.configure(api_key=GEMINI_API_KEY)

# --- Pydantic 모델 (이하 동일) ---
class FinancialItem(BaseModel):
    rcept_no: str
    bsns_year: str
    stock_code: Optional[str] = None
    reprt_code: str
    account_nm: str
    fs_div: str
    fs_nm: str
    sj_div: str
    sj_nm: str
    thstrm_nm: str
    thstrm_dt: str
    thstrm_amount: str
    thstrm_add_amount: Optional[str] = None
    frmtrm_nm: Optional[str] = None
    frmtrm_dt: Optional[str] = None
    frmtrm_amount: Optional[str] = None
    frmtrm_add_amount: Optional[str] = None
    bfefrmtrm_nm: Optional[str] = None
    bfefrmtrm_dt: Optional[str] = None
    bfefrmtrm_amount: Optional[str] = None
    ord: int
    currency: str

app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

corp_codes_path = Path(__file__).parent.parent / "data" / "corp_codes.json"
corp_codes = []
if corp_codes_path.exists():
    with open(corp_codes_path, 'r', encoding='utf-8') as f:
        corp_codes = json.load(f)

@app.get("/api/search", response_model=List[Dict[str, str]])
def search_corp(name: Optional[str] = Query(None, min_length=1)):
    if not name or not corp_codes: return []
    return [corp for corp in corp_codes if name.lower() in corp.get("corp_name", "").lower()]

@app.get("/api/financials")
async def get_financials(corp_code: str, bsns_year: str, reprt_code: str):
    params = {"crtfc_key": OPENDART_API_KEY, "corp_code": corp_code, "bsns_year": bsns_year, "reprt_code": reprt_code}
    async with httpx.AsyncClient() as client:
        try:
            response = await client.get(OPENDART_API_URL, params=params)
            response.raise_for_status()
        except httpx.RequestError as exc:
            raise HTTPException(status_code=503, detail=f"외부 API 요청 오류: {exc}")
    data = response.json()
    if data.get("status") != "000": raise HTTPException(status_code=400, detail=f"OpenDART API 오류: {data.get('message')}")
    return data.get("list", [])

@app.get("/api/financials/trend")
async def get_financials_trend(corp_code: str, account_nm: str):
    current_year = datetime.now().year
    years = [str(year) for year in range(current_year - 5, current_year)]
    async def fetch_year_data(client, year):
        params = {"crtfc_key": OPENDART_API_KEY, "corp_code": corp_code, "bsns_year": year, "reprt_code": "11011"}
        try:
            response = await client.get(OPENDART_API_URL, params=params)
            if response.status_code != 200: return None
            data = response.json()
            if data.get("status") != "000": return None
            for item in data.get("list", []):
                if item.get("account_nm") == account_nm: return {"year": year, "amount": int(item.get("thstrm_amount", "0").replace(",", ""))}
            return None
        except Exception: return None
    async with httpx.AsyncClient() as client:
        tasks = [fetch_year_data(client, year) for year in years]
        results = await asyncio.gather(*tasks)
    return sorted([res for res in results if res is not None], key=lambda x: x['year'])

@app.post("/api/analyze/financials")
async def analyze_financials(financial_data: List[FinancialItem]):
    model = genai.GenerativeModel('gemini-1.5-flash-latest')
    prompt = """
    당신은 전문 금융 분석가입니다. 아래의 재무 데이터를 보고, 재무 지식이 없는 일반인도 이해하기 쉽게 분석해주세요.
    - 친절하고 부드러운 말투를 사용해주세요.
    - 각 주요 계정(매출액, 영업이익, 당기순이익, 부채총계, 자본총계)에 대해 간단히 설명해주세요.
    - 당기 실적과 전기 실적을 비교해서 회사가 성장하고 있는지, 혹은 어려움을 겪고 있는지 설명해주세요.
    - 긍정적인 부분과 우려되는 부분을 나누어서 요약해주세요.
    - 전체적인 내용을 바탕으로 간단한 최종 결론을 내려주세요.
    - 결과는 마크다운 형식을 사용해서 보기 좋게 정리해주세요.

    [재무 데이터]
    """
    data_str = json.dumps([item.dict() for item in financial_data], indent=2, ensure_ascii=False)
    prompt += data_str
    try:
        response = await model.generate_content_async(prompt)
        return {"analysis": response.text}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Gemini API 처리 중 오류 발생: {e}")

app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")