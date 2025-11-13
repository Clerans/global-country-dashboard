const searchBtn = document.getElementById('searchBtn');
const countryInput = document.getElementById('countryInput');
const countryInfo = document.getElementById('countryInfo');
const weatherInfo = document.getElementById('weatherInfo');
const covidInfo = document.getElementById('covidInfo');
const loading = document.getElementById('loading');
const choicesDiv = document.getElementById('choices');
const errorDiv = document.getElementById('error'); // <-- NEW: Error div
let covidChart;

// --- NEW: Set default chart text color for dark theme ---
Chart.defaults.color = '#e1e1e6';

// Add your OpenWeatherMap API key here
const WEATHER_API_KEY = "93b9148147be0712dd20773507e99af6"; // <-- REPLACE THIS

// Helper function for safe fetch
async function safeFetch(url) {
    const res = await fetch(url);
    if (!res.ok) {
        const text = await res.text().catch(() => '');
        const err = new Error(`HTTP ${res.status} - ${url} ${text ? `: ${text}` : ''}`);
        err.status = res.status;
        throw err;
    }
    return res.json();
}

// Ensure the canvas exists before drawing chart
function ensureCovidCanvas() {
    covidInfo.innerHTML = `<canvas id="covidChart" aria-label="COVID chart" role="img"></canvas>`;
    return document.getElementById('covidChart');
}

// Helper to render a brief country card
function renderCountryCard(info) {
    const capital = info.capital ? info.capital[0] : "N/A";
    const currency = info.currencies ? Object.keys(info.currencies)[0] : "N/A";
    const region = info.region || "N/A";
    const flag = info.flags && (info.flags.png || info.flags.svg) ? (info.flags.png || info.flags.svg) : "";

    countryInfo.innerHTML = `
        <h2>${info.name.common} ${info.cca2 ? `(${info.cca2})` : ""}</h2>
        ${flag ? `<img src="${flag}" alt="Flag of ${info.name.common}">` : ""}
        <p><strong>Capital:</strong> ${capital}</p>
        <p><strong>Region:</strong> ${region}</p>
        <p><strong>Population:</strong> ${info.population ? info.population.toLocaleString() : "N/A"}</p>
        <p><strong>Currency:</strong> ${currency}</p>
    `;
}

async function fetchAndRender(countryQuery) {
    loading.style.display = "block";
    countryInfo.innerHTML = weatherInfo.innerHTML = covidInfo.innerHTML = "";
    choicesDiv.innerHTML = "";
    errorDiv.style.display = "none"; // <-- NEW: Hide error on new search

    try {
        // --- RestCountries: try fullText first, fall back to partial search
        let countryData;
        try {
            countryData = await safeFetch(`https://restcountries.com/v3.1/name/${encodeURIComponent(countryQuery)}?fullText=true`);
        } catch (err) {
            // Not fatal: fall back to broad search
            console.warn('fullText search failed or no exact match, falling back to partial search:', err);
            countryData = await safeFetch(`https://restcountries.com/v3.1/name/${encodeURIComponent(countryQuery)}?fullText=false`);
        }

        if (!Array.isArray(countryData) || countryData.length === 0) {
            throw new Error('No country data returned from RestCountries');
        }

        // Choose best match: exact common name -> altSpellings -> translations -> fallback to first
        const lowerInput = countryQuery.trim().toLowerCase();
        let info = countryData.find(c => c.name && c.name.common && c.name.common.toLowerCase() === lowerInput)
            || countryData.find(c => c.altSpellings && c.altSpellings.some(a => a.toLowerCase() === lowerInput))
            || countryData.find(c => c.translations && Object.values(c.translations).some(t => (t.common || "").toLowerCase() === lowerInput))
            || countryData[0];

        // If there are multiple results and we didn't find an exact match, let the user choose
        if (countryData.length > 1 && info !== countryData[0] && !countryData.some(c => (c.name.common && c.name.common.toLowerCase() === lowerInput) || (c.altSpellings && c.altSpellings.some(a => a.toLowerCase() === lowerInput)))) {
            // If we did not find a clear exact match, present choices if reasonable in number
            if (countryData.length <= 8) {
                choicesDiv.innerHTML = "";
                countryData.forEach((c, idx) => {
                    const btn = document.createElement('button');
                    btn.className = 'choice-btn';
                    btn.textContent = `${c.name.common} ${c.cca2 ? `(${c.cca2})` : ""}`;
                    btn.onclick = () => {
                        choicesDiv.innerHTML = "";
                        handleCountrySelection(c);
                    };
                    choicesDiv.appendChild(btn);
                });
                // also show note
                const note = document.createElement('div');
                note.style.marginLeft = '8px';
                note.style.alignSelf = 'center';
                note.textContent = 'Multiple matches — pick the correct country above.';
                choicesDiv.appendChild(note);
                loading.style.display = "none";
                return; // wait for user to choose
            } else {
                console.warn('Many matches returned; defaulting to first item.');
                info = countryData[0];
            }
        }

        // If we get here, proceed with the chosen info
        await handleCountrySelection(info);

    } catch (err) {
        console.error('Search failed:', err);
        // --- NEW: Show inline error instead of alert ---
        errorDiv.textContent = 'Could not find data for that query. Please try a different name.';
        errorDiv.style.display = 'block';
    } finally {
        loading.style.display = "none";
    }
}

async function handleCountrySelection(info) {
    renderCountryCard(info);

    const capital = info.capital ? info.capital[0] : "N/A";

    // --- Weather
    if (capital !== "N/A" && WEATHER_API_KEY && WEATHER_API_KEY !== "YOUR_OPENWEATHERMAP_KEY") {
        try {
            const weatherData = await safeFetch(
                `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(capital)}&appid=${WEATHER_API_KEY}&units=metric`
            );
            const iconUrl = `https://openweathermap.org/img/wn/${weatherData.weather[0].icon}@2x.png`;
            weatherInfo.innerHTML = `
                <h3>Weather in ${capital}</h3>
                <img src="${iconUrl}" alt="Weather icon">
                <p><strong>Temperature:</strong> ${weatherData.main.temp} °C</p>
                <p><strong>Humidity:</strong> ${weatherData.main.humidity} %</p>
                <p><strong>Condition:</strong> ${weatherData.weather[0].description}</p>
            `;
        } catch (err) {
            console.warn('Weather fetch failed:', err);
            if (err.status === 401 || err.status === 403) {
                weatherInfo.innerHTML = `<h3>Weather in ${capital}</h3><p>Weather data unavailable (invalid or missing API key). Set your OpenWeatherMap key in script.js.</p>`;
            } else {
                weatherInfo.innerHTML = `<h3>Weather in ${capital}</h3><p>Weather data unavailable.</p>`;
            }
        }
    } else if (capital === "N/A") {
        weatherInfo.innerHTML = "<h3>Weather</h3><p>Weather data unavailable (no capital).</p>";
    } else {
        weatherInfo.innerHTML = `<h3>Weather</h3><p>No OpenWeatherMap API key provided. To show live weather, add your key in <code>script.js</code>.</p>`;
    }

    // --- COVID (disease.sh)
    try {
        const canvas = ensureCovidCanvas();
        let covidData;
        try {
            covidData = await safeFetch(`https://disease.sh/v3/covid-19/countries/${encodeURIComponent(info.name.common)}?strict=true`);
        } catch (err) {
            console.warn('COVID fetch by common name failed:', err);
            if (info.cca2) {
                try {
                    covidData = await safeFetch(`https://disease.sh/v3/covid-19/countries/${encodeURIComponent(info.cca2)}?strict=true`);
                } catch (err2) {
                    console.warn('COVID fetch by cca2 failed:', err2);
                    throw err2;
                }
            } else {
                throw err;
            }
        }

        const chartData = {
            labels: ['Cases', 'Deaths', 'Recovered'],
            datasets: [{
                label: `COVID-19 Stats in ${info.name.common}`,
                data: [
                    covidData.cases || 0,
                    covidData.deaths || 0,
                    covidData.recovered || 0
                ],
                backgroundColor: ['#f39c12','#e74c3c','#2ecc71']
            }]
        };

        const ctx = canvas.getContext('2d');
        if (covidChart) covidChart.destroy();
        covidChart = new Chart(ctx, {
            type: 'bar',
            data: chartData,
            options: {
                responsive: true,
                plugins: {
                    legend: { display: false },
                    title: {
                        display: true,
                        text: `COVID-19: ${info.name.common}`
                    }
                },
                scales: {
                    // --- NEW: Set grid line color for dark theme ---
                    y: { 
                        beginAtZero: true,
                        grid: { 
                            color: '#3a3d4d' 
                        }
                    },
                    x: {
                        grid: {
                            color: '#3a3d4d'
                        }
                    }
                }
            }
        });
    } catch (err) {
        console.warn('COVID/data/chart error:', err);
        covidInfo.innerHTML = "<h3>COVID-19</h3><p>COVID-19 data unavailable.</p>";
    }
}

// Click & Enter handling
async function doSearch() {
    const country = countryInput.value.trim();
    if (!country) {
        // --- NEW: Show inline error instead of alert ---
        errorDiv.textContent = 'Please enter a country name!';
        errorDiv.style.display = 'block';
        return;
    }
    errorDiv.style.display = 'none'; // Hide error if there was one
    await fetchAndRender(country);
}

searchBtn.addEventListener('click', doSearch);
countryInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doSearch();
});