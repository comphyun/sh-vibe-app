
document.addEventListener('DOMContentLoaded', () => {
    const searchInput = document.getElementById('search-input');
    const resultsList = document.getElementById('results');
    const API_URL = 'http://127.0.0.1:8000'; // 로컬 FastAPI 서버 주소

    const search = async (query) => {
        if (query.length === 0) {
            resultsList.innerHTML = '';
            return;
        }

        try {
            const response = await fetch(`${API_URL}/api/search?name=${encodeURIComponent(query)}`);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const data = await response.json();
            displayResults(data);
        } catch (error) {
            console.error('Error fetching data:', error);
            resultsList.innerHTML = '<li>검색 중 오류가 발생했습니다.</li>';
        }
    };

    const displayResults = (data) => {
        resultsList.innerHTML = ''; // 이전 결과 초기화

        if (data.length === 0) {
            resultsList.innerHTML = '<li>검색 결과가 없습니다.</li>';
            return;
        }

        data.forEach(corp => {
            const listItem = document.createElement('li');
            const link = document.createElement('a');
            
            // 링크 설정
            const corpCode = corp.corp_code;
            const corpName = corp.corp_name;
            link.href = `dashboard.html?corp_code=${encodeURIComponent(corpCode)}&corp_name=${encodeURIComponent(corpName)}`;
            
            // 링크 텍스트 설정
            link.innerHTML = `<span class="corp-name">${corpName}</span> <span class="corp-code">(고유번호: ${corpCode})</span>`;
            
            listItem.appendChild(link);
            resultsList.appendChild(listItem);
        });
    };

    searchInput.addEventListener('input', (e) => {
        search(e.target.value);
    });
});
