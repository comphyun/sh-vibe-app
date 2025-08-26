
document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const corpCodeInput = document.getElementById('corp-code');
    const bsnsYearSelect = document.getElementById('bsns-year');
    const reprtCodeSelect = document.getElementById('reprt-code');
    const fetchButton = document.getElementById('fetch-button');
    const aiAnalysisButton = document.getElementById('ai-analysis-button');
    const pageTitle = document.querySelector('h1');
    const kpiContainer = document.getElementById('kpi-cards-container');
    const aiAnalysisContainer = document.getElementById('ai-analysis-container');
    const bsChartCanvas = document.getElementById('bs-chart');
    const isChartCanvas = document.getElementById('is-chart');
    const trendChartCanvas = document.getElementById('trend-chart');

    // --- Constants & State ---
    const API_URL = 'http://127.0.0.1:8000';
    let bsChart, isChart, trendChart = null;
    let currentFinancialData = null;

    // --- Utility Functions ---
    const formatCurrency = (value) => {
        if (value === 0) return '0';
        if (!value) return '-';
        const num = parseFloat(value);
        if (Math.abs(num) >= 1e12) return (num / 1e12).toFixed(2) + '조';
        if (Math.abs(num) >= 1e8) return (num / 1e8).toFixed(2) + '억';
        if (Math.abs(num) >= 1e4) return (num / 1e4).toFixed(2) + '만';
        return num.toLocaleString();
    };

    // --- Initialization ---
    const initialize = () => {
        const currentYear = new Date().getFullYear();
        for (let year = currentYear; year >= 2015; year--) {
            const option = document.createElement('option');
            option.value = year;
            option.textContent = `${year}년`;
            bsnsYearSelect.appendChild(option);
        }

        const params = new URLSearchParams(window.location.search);
        const corpCodeFromUrl = params.get('corp_code');
        const corpNameFromUrl = params.get('corp_name');

        if (corpCodeFromUrl) corpCodeInput.value = corpCodeFromUrl;
        if (corpNameFromUrl) pageTitle.textContent = `${corpNameFromUrl} 재무 정보 대시보드`;
        
        fetchButton.addEventListener('click', handleFetchData);
        aiAnalysisButton.addEventListener('click', handleAiAnalysis);
        aiAnalysisButton.style.display = 'none'; // Initially hide AI button
    };

    // --- Data Fetching & Rendering ---
    const handleFetchData = async () => {
        const corpCode = corpCodeInput.value.trim();
        const bsnsYear = bsnsYearSelect.value;
        const reprtCode = reprtCodeSelect.value;

        if (!corpCode || !bsnsYear) {
            alert('회사 고유번호와 사업연도를 모두 입력해주세요.');
            return;
        }

        try {
            const response = await fetch(`${API_URL}/api/financials?corp_code=${corpCode}&bsns_year=${bsnsYear}&reprt_code=${reprtCode}`);
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || '주요 재무 정보를 가져오는 데 실패했습니다.');
            }
            currentFinancialData = await response.json(); // Store data
            renderDashboard(currentFinancialData, corpCode);
        } catch (error) {
            console.error('Error fetching main financial data:', error);
            alert(`오류: ${error.message}`);
        }
    };

    const handleAiAnalysis = async () => {
        if (!currentFinancialData) {
            alert('먼저 재무 정보를 조회해주세요.');
            return;
        }
        aiAnalysisContainer.style.display = 'block';
        aiAnalysisContainer.innerHTML = '<p>AI가 재무 데이터를 분석 중입니다. 잠시만 기다려주세요...</p>';

        try {
            const response = await fetch(`${API_URL}/api/analyze/financials`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(currentFinancialData)
            });
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || 'AI 분석에 실패했습니다.');
            }
            const result = await response.json();
            aiAnalysisContainer.innerHTML = marked.parse(result.analysis);
        } catch (error) {
            console.error('Error fetching AI analysis:', error);
            aiAnalysisContainer.innerHTML = `<p style="color: red;">AI 분석 중 오류 발생: ${error.message}</p>`;
        }
    };

    const renderDashboard = (data, corpCode) => {
        renderKpiCards(data);
        renderBalanceSheetChart(data);
        renderIncomeStatementChart(data);
        fetchAndRenderTrendChart(corpCode, '매출액');
        aiAnalysisButton.style.display = 'inline-block'; // Show AI button after fetching data
        aiAnalysisContainer.style.display = 'none'; // Hide old analysis
    };

    const renderKpiCards = (data) => {
        kpiContainer.innerHTML = '';
        const kpiAccounts = ['매출액', '영업이익', '당기순이익'];
        kpiAccounts.forEach(accountName => {
            const accountData = data.find(item => item.account_nm === accountName);
            const value = accountData ? parseFloat(accountData.thstrm_amount.replace(/,/g, '')) : 0;
            const card = document.createElement('div');
            card.className = 'kpi-card';
            card.innerHTML = `<div class="kpi-title">${accountName}</div><div class="kpi-value">${formatCurrency(value)}</div>`;
            kpiContainer.appendChild(card);
        });
    };

    const createChart = (canvas, existingChart, chartType, title, labels, datasets) => {
        if (existingChart) existingChart.destroy();
        return new Chart(canvas.getContext('2d'), {
            type: chartType,
            data: { labels, datasets },
            options: {
                scales: { y: { ticks: { callback: formatCurrency } } },
                plugins: { title: { display: true, text: title } }
            }
        });
    };

    const renderBalanceSheetChart = (data) => {
        const accounts = ['유동자산', '부채총계', '자본총계'];
        const filteredData = data.filter(item => accounts.includes(item.account_nm));
        const labels = filteredData.map(item => item.account_nm);
        const thstrmAmount = filteredData.map(item => parseFloat(item.thstrm_amount.replace(/,/g, '')) || 0);
        const frmtrmAmount = filteredData.map(item => parseFloat(item.frmtrm_amount.replace(/,/g, '')) || 0);
        bsChart = createChart(bsChartCanvas, bsChart, 'bar', '재무상태표 (당기/전기)', labels, [
            { label: '당기', data: thstrmAmount, backgroundColor: 'rgba(57, 127, 231, 0.7)' },
            { label: '전기', data: frmtrmAmount, backgroundColor: 'rgba(150, 150, 150, 0.7)' }
        ]);
    };

    const renderIncomeStatementChart = (data) => {
        const accounts = ['매출액', '영업이익', '당기순이익'];
        const filteredData = data.filter(item => accounts.includes(item.account_nm));
        const labels = filteredData.map(item => item.account_nm);
        const thstrmAmount = filteredData.map(item => parseFloat(item.thstrm_amount.replace(/,/g, '')) || 0);
        const frmtrmAmount = filteredData.map(item => parseFloat(item.frmtrm_amount.replace(/,/g, '')) || 0);
        isChart = createChart(isChartCanvas, isChart, 'bar', '손익계산서 (당기/전기)', labels, [
            { label: '당기', data: thstrmAmount, backgroundColor: 'rgba(75, 192, 192, 0.7)' },
            { label: '전기', data: frmtrmAmount, backgroundColor: 'rgba(150, 150, 150, 0.7)' }
        ]);
    };

    const fetchAndRenderTrendChart = async (corpCode, accountNm) => {
        try {
            const response = await fetch(`${API_URL}/api/financials/trend?corp_code=${corpCode}&account_nm=${encodeURIComponent(accountNm)}`);
            if (!response.ok) return;
            const trendData = await response.json();
            if (trendData.length === 0) return;
            const labels = trendData.map(item => item.year);
            const amounts = trendData.map(item => item.amount);
            trendChart = createChart(trendChartCanvas, trendChart, 'line', `최근 5년간 ${accountNm} 추이`, labels, [{
                label: `${accountNm} 추이`,
                data: amounts,
                borderColor: 'rgba(255, 99, 132, 1)',
                backgroundColor: 'rgba(255, 99, 132, 0.2)',
                fill: true,
                tension: 0.1
            }]);
        } catch (error) {
            console.error('Error fetching trend data:', error);
        }
    };

    // --- Start the App ---
    initialize();
});
