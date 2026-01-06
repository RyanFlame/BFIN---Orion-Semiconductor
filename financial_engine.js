/**
 * ORION SEMICONDUCTOR - FINANCIAL ENGINE (Group 07)
 * Handles Black-Scholes-Merton Logic, Binomial Tree Generation, and UI Updates.
 */

// ==========================================
// 1. MATHEMATICAL CORE (The Brains)
// ==========================================

const MathLib = {
    // Cumulative Normal Distribution (N(x)) - Approximation for BSM
    NormSDist: function(z) {
        const p = 0.2316419;
        const b1 = 0.319381530;
        const b2 = -0.356563782;
        const b3 = 1.781477937;
        const b4 = -1.821255978;
        const b5 = 1.330274429;
        const t = 1 / (1 + p * Math.abs(z));
        const sigma = Math.abs(z); // Standard normal pdf
        
        // Taylor series approximation
        const Z = (1 / (Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * z * z);
        const P = 1 - Z * (b1 * t + b2 * Math.pow(t, 2) + b3 * Math.pow(t, 3) + b4 * Math.pow(t, 4) + b5 * Math.pow(t, 5));
        
        return (z < 0) ? 1 - P : P;
    },

    // Black-Scholes-Merton Calculator
    calculateMerton: function(V, F, T, r, sigma) {
        // Handle edge cases to prevent NaN
        if (T <= 0 || sigma <= 0) return { E: Math.max(V - F, 0), D: Math.min(V, F), probDef: (V < F ? 1 : 0) };

        const d1 = (Math.log(V / F) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
        const d2 = d1 - sigma * Math.sqrt(T);

        const Nd1 = this.NormSDist(d1);
        const Nd2 = this.NormSDist(d2);
        const N_minus_d2 = this.NormSDist(-d2); // Risk-neutral Prob of Default

        // Merton Formulas
        const E = V * Nd1 - F * Math.exp(-r * T) * Nd2; // Equity (Call)
        const D = V - E; // Debt (derived from V = E + D)
        const Put = F * Math.exp(-r * T) - D; // Value of the "Default Put" option

        return {
            Equity: E,
            Debt: D,
            ProbDefault: N_minus_d2,
            PutValue: Put,
            d1: d1,
            d2: d2
        };
    }
};

// ==========================================
// 2. STATE MANAGEMENT & DOM ELEMENTS
// ==========================================

const DOM = {
    sliders: {
        V: document.getElementById('slider-asset'),
        sigma: document.getElementById('slider-vol'),
        T: document.getElementById('slider-time'),
        F: document.getElementById('slider-face'),
        r: document.getElementById('slider-rate'),
        // NEW SIM SLIDERS
        simF: document.getElementById('slider-sim-face'),
        simR: document.getElementById('slider-sim-rate'),
        simT: document.getElementById('slider-sim-time')
    },
    displays: {
        V: document.getElementById('disp-asset'),
        sigma: document.getElementById('disp-vol'),
        T: document.getElementById('disp-time'),
        F: document.getElementById('val-face'),
        r: document.getElementById('val-rate'),

        simF: document.getElementById('val-sim-face'),
        simR: document.getElementById('val-sim-rate'),
        simT: document.getElementById('val-sim-time'),
        
        // KPI Cards
        kpiV: document.getElementById('val-asset-display'),
        kpiE: document.getElementById('display-equity'),
        kpiD: document.getElementById('display-debt'),
        kpiP: document.getElementById('display-prob'),
        probCard: document.getElementById('prob-card'),
        zonePill: document.getElementById('zone-indicator'),
        
        // Strategic Cards
        recCredit: document.getElementById('rec-credit-text'),
        tagCredit: document.getElementById('tag-credit'),
        recPivot: document.getElementById('rec-pivot-text'),
        tagPivot: document.getElementById('tag-pivot'),
        recGov: document.getElementById('rec-gov-text'),
        tagGov: document.getElementById('tag-gov'),
        cardCredit: document.getElementById('card-credit'),
        cardPivot: document.getElementById('card-pivot'),
        cardGov: document.getElementById('card-gov')
    }
};

// Global State
let state = {
    V: 100,
    sigma: 0.40,
    T: 2.0,
    F: 85,
    r: 0.05
};

// Chart Instances
let structureChartInstance = null;
let transferChartInstance = null;

// ==========================================
// 3. UI UPDATES & LOGIC
// ==========================================

function updateDashboard() {
    // 1. Read Inputs
    state.V = parseFloat(DOM.sliders.V.value);
    state.sigma = parseFloat(DOM.sliders.sigma.value) / 100;
    state.T = parseFloat(DOM.sliders.T.value);
    state.F = parseFloat(DOM.sliders.F.value);
    state.r = parseFloat(DOM.sliders.r.value) / 100;

    // 2. Update Label Displays
    DOM.displays.V.innerText = `$${state.V}M`;
    DOM.displays.sigma.innerText = `${Math.round(state.sigma*100)}%`;
    DOM.displays.T.innerText = `${state.T} Yrs`;
    DOM.displays.F.innerText = `$${state.F}M`;
    DOM.displays.r.innerText = `${(state.r*100).toFixed(1)}%`;

    if(DOM.sliders.simF) {
        DOM.sliders.simF.value = state.F;
        DOM.displays.simF.innerText = `$${state.F}M`;
        
        DOM.sliders.simR.value = (state.r * 100).toFixed(1);
        DOM.displays.simR.innerText = `${(state.r * 100).toFixed(1)}%`;
        
        DOM.sliders.simT.value = state.T;
        DOM.displays.simT.innerText = `${state.T} Yrs`;
    }


    // 3. Run Calculations (Current Scenario)
    const currentResults = MathLib.calculateMerton(state.V, state.F, state.T, state.r, state.sigma);

    // 4. Run Calculations (Baseline Reference for Wealth Transfer)
    // We assume "Status Quo" is always Sigma = 40% for comparison
    const baseResults = MathLib.calculateMerton(state.V, state.F, state.T, state.r, 0.40);

    // 5. Update KPI Cards
    DOM.displays.kpiV.innerText = state.V.toFixed(1);
    DOM.displays.kpiE.innerText = `$${currentResults.Equity.toFixed(1)}M`;
    DOM.displays.kpiD.innerText = `$${currentResults.Debt.toFixed(1)}M`;
    DOM.displays.kpiP.innerText = `${(currentResults.ProbDefault * 100).toFixed(1)}%`;

    // 6. Update Visual Styles (Colors based on Risk)
    updateRiskStyling(currentResults.ProbDefault);

    // 7. Update Charts
    updateCharts(currentResults, baseResults);

    // 8. Update Binomial Tree
    renderBinomialTree(state.V, state.sigma, state.T, state.F);

    // 9. Update Strategic Matrix (Auto-Analyst)
    updateStrategyMatrix(currentResults, baseResults);
}

function updateRiskStyling(prob) {
    const card = DOM.displays.probCard;
    const pill = DOM.displays.zonePill;

    // Remove old classes
    card.classList.remove('alert', 'safe', 'warning');
    pill.classList.remove('distressed', 'safe', 'warning');
    
    // Logic similar to Image 2
    if (prob > 0.50) {
        card.classList.add('alert');
        pill.innerText = "Zone: INSOLVENCY RISK";
        pill.style.background = "#FCE8E6"; pill.style.color = "#C5221F";
    } else if (prob > 0.20) {
        card.classList.add('warning'); // You'd need to add .warning css if you want distinct yellow
        pill.innerText = "Zone: Distressed";
        pill.style.background = "#FEF7E0"; pill.style.color = "#B06000";
    } else {
        card.classList.add('safe'); // Green styling
        pill.innerText = "Zone: Safe / Investment Grade";
        pill.style.background = "#E6F4EA"; pill.style.color = "#137333";
    }
}

function updateStrategyMatrix(curr, base) {
    // 1. Debt Repurchase Strategy
    // Fair value of debt relative to Face Value
    const debtPriceCent = (curr.Debt / state.F) * 100;
    DOM.displays.recCredit.innerText = `Model Fair Value: ${debtPriceCent.toFixed(1)}¢. Buyback attractive if market < ${debtPriceCent.toFixed(1)}¢.`;
    
    // 2. Project Singularity (Pivot)
    // Compare current Equity to Base Equity (Wealth Transfer)
    const wealthTransfer = curr.Equity - base.Equity;
    
    if (state.sigma > 0.60) {
        DOM.displays.recPivot.innerText = `HIGH RISK: Shareholders gain $${wealthTransfer.toFixed(1)}M purely from volatility.`;
        DOM.displays.tagPivot.innerText = "REJECT";
        DOM.displays.tagPivot.className = "status-tag red";
        DOM.displays.cardPivot.style.borderLeftColor = "#C5221F";
    } else {
        DOM.displays.recPivot.innerText = "Volatility is within standard bounds.";
        DOM.displays.tagPivot.innerText = "MONITOR";
        DOM.displays.tagPivot.className = "status-tag yellow";
        DOM.displays.cardPivot.style.borderLeftColor = "#F4B400";
    }

    // 3. Governance Warning
    if (curr.ProbDefault > 0.40) {
        DOM.displays.recGov.innerText = "Default Prob > 40%. Fiduciary duty shifts to creditors.";
        DOM.displays.tagGov.innerText = "CRITICAL";
        DOM.displays.tagGov.className = "status-tag red";
    } else {
        DOM.displays.recGov.innerText = "Conflict manageable. Focus on covenants.";
        DOM.displays.tagGov.innerText = "SAFE";
        DOM.displays.tagGov.className = "status-tag green";
    }
}

// ==========================================
// 4. CHART.JS INTEGRATION
// ==========================================

function initCharts() {
    // A. Donut Chart (Capital Structure)
    const ctxStructure = document.getElementById('structureChart').getContext('2d');
    structureChartInstance = new Chart(ctxStructure, {
        type: 'doughnut',
        data: {
            labels: ['Equity (Call)', 'Debt (Bond)'],
            datasets: [{
                data: [33, 67],
                backgroundColor: ['#2D3C59', '#edb926'], // Blue for Equity, Red for Debt
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: { legend: { position: 'bottom' } }
        }
    });

    // B. Bar Chart (Wealth Transfer)
    const ctxTransfer = document.getElementById('transferChart').getContext('2d');
    transferChartInstance = new Chart(ctxTransfer, {
        type: 'bar',
        data: {
            labels: ['Equity Value', 'Debt Value'],
            datasets: [
                {
                    label: 'Status Quo (40%)',
                    data: [0, 0],
                    backgroundColor: '#B0BEC5' // Grey
                },
                {
                    label: 'Current Sim',
                    data: [0, 0],
                    backgroundColor: ['#2D3C59', '#edb926'] 
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { y: { beginAtZero: true } },
            plugins: { legend: { display: false } } // Hide legend for cleaner look
        }
    });
}

function updateCharts(curr, base) {
    // Update Donut
    structureChartInstance.data.datasets[0].data = [curr.Equity, curr.Debt];
    structureChartInstance.update('none'); // 'none' mode for smooth animation

    // Update Bar Chart (Comparison)
    transferChartInstance.data.datasets[0].data = [base.Equity, base.Debt]; // Grey bars
    transferChartInstance.data.datasets[1].data = [curr.Equity, curr.Debt]; // Colored bars
    transferChartInstance.update('none');
}

// ==========================================
// 5. DYNAMIC BINOMIAL TREE (SVG)
// ==========================================

// In financial_engine.js

function renderBinomialTree(V, sigma, T, F) {
    const container = document.getElementById('tree-container');
    const steps = 2; 
    const dt = 1; 
    
    const u = Math.exp(sigma * Math.sqrt(dt));
    const d = 1 / u;
    
    // Node Values
    const V_0 = V;
    const V_u = V * u;
    const V_d = V * d;
    const V_uu = V * u * u;
    const V_ud = V;
    const V_dd = V * d * d;

    // SVG Setup - CHANGED for Responsiveness
    const width = 600;
    const height = 300;
    const startX = 50;
    const startY = height / 2;
    const gapX = 240;
    const gapY = 75;

    // We use viewBox to allow scaling, and width/height="100%" to fill container
    let svgHTML = `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">`;
    
    // --- EDGES ---
    svgHTML += drawLine(startX, startY, startX + gapX, startY - gapY);
    svgHTML += drawLine(startX, startY, startX + gapX, startY + gapY);
    
    svgHTML += drawLine(startX + gapX, startY - gapY, startX + gapX*2, startY - gapY*2 + 40);
    svgHTML += drawLine(startX + gapX, startY - gapY, startX + gapX*2, startY);

    svgHTML += drawLine(startX + gapX, startY + gapY, startX + gapX*2, startY);
    svgHTML += drawLine(startX + gapX, startY + gapY, startX + gapX*2, startY + gapY*2 - 40);

    // --- NODES ---
    svgHTML += drawNode(startX, startY, V_0, "V₀");
    svgHTML += drawNode(startX + gapX, startY - gapY, V_u, "Vᵤ");
    svgHTML += drawNode(startX + gapX, startY + gapY, V_d, "Vd");
    svgHTML += drawNode(startX + gapX*2, startY - gapY*2 + 40, V_uu, "Vᵤᵤ");
    svgHTML += drawNode(startX + gapX*2, startY, V_ud, "Vᵤd");
    svgHTML += drawNode(startX + gapX*2, startY + gapY*2 - 40, V_dd, "Vdd");

    svgHTML += `</svg>`;
    container.innerHTML = svgHTML;
}

function drawLine(x1, y1, x2, y2) {
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#CCC" stroke-width="2" />`;
}

function drawNode(x, y, value, label) {
    const isDistressed = value < state.F; // Color node red if Asset Value < Debt Face
    const color = isDistressed ? "#D93025" : "#0056D2"; // Red or Blue
    const fill = isDistressed ? "#FCE8E6" : "#E6F4EA";
    
    return `
        <circle cx="${x}" cy="${y}" r="25" fill="${fill}" stroke="${color}" stroke-width="2" />
        <text x="${x}" y="${y+4}" font-family="Arial" font-size="12" font-weight="bold" fill="${color}" text-anchor="middle">${Math.round(value)}</text>
        <text x="${x}" y="${y+35}" font-family="Arial" font-size="10" fill="#888" text-anchor="middle">${label}</text>
    `;
}

// ==========================================
// 6. INITIALIZATION & EVENTS
// ==========================================

// Switch Tabs (Merton vs Tree)
function switchView(viewName) {
    const mertonDiv = document.getElementById('view-merton');
    const treeDiv = document.getElementById('view-tree');
    const tabs = document.querySelectorAll('.tab-btn');

    if (viewName === 'merton') {
        mertonDiv.style.display = 'block';
        treeDiv.style.display = 'none';
        tabs[0].classList.add('active');
        tabs[1].classList.remove('active');
    } else {
        mertonDiv.style.display = 'none';
        treeDiv.style.display = 'block';
        tabs[0].classList.remove('active');
        tabs[1].classList.add('active');
    }
}

// In financial_engine.js

function setScenario(type) {
    // 1. Update Logic
    if (type === 'base') {
        DOM.sliders.V.value = 100;
        DOM.sliders.sigma.value = 40;
    } else if (type === 'singularity') {
        DOM.sliders.V.value = 100;
        DOM.sliders.sigma.value = 70;
    } else if (type === 'swan') {
        DOM.sliders.V.value = 75; 
        DOM.sliders.sigma.value = 90; 
    }

    // 2. Update Visuals (The Fix)
    // Remove 'active' from all buttons
    document.querySelectorAll('.scenario-selector .pill-btn').forEach(btn => {
        btn.classList.remove('active');
    });

    // Add 'active' to the correct button based on type
    if (type === 'base') document.querySelector('button[onclick="setScenario(\'base\')"]').classList.add('active');
    if (type === 'singularity') document.querySelector('button[onclick="setScenario(\'singularity\')"]').classList.add('active');
    if (type === 'swan') document.querySelector('button[onclick="setScenario(\'swan\')"]').classList.add('active');

    // 3. Trigger Dashboard Recalculation
    updateDashboard();
    
    // 4. Update Slider Tracks
    updateSliderTracks();
}

// Reset Model to Default State
function resetModel() {
    DOM.sliders.V.value = 100;
    DOM.sliders.sigma.value = 40;
    DOM.sliders.T.value = 2;
    DOM.sliders.F.value = 85;
    DOM.sliders.r.value = 5;
    updateDashboard();
    updateSliderTracks();
}

// Update Slider Track Colors
function updateSliderTracks() {
    // 1. Main Dashboard Sliders (Blue)
    const blueSliders = [DOM.sliders.V, DOM.sliders.sigma, DOM.sliders.T];
    blueSliders.forEach(slider => {
        if (!slider) return; // Safety check
        const value = (slider.value - slider.min) / (slider.max - slider.min) * 100;
        slider.style.background = `linear-gradient(to right, #2D3C59 0%, #2D3C59 ${value}%, #E0E0E0 ${value}%, #E0E0E0 100%)`;
    });

    // 2. Advanced & Sim Sliders (Yellow/Gold)
    // Add the new SIM sliders to this list
    const goldSliders = [
        DOM.sliders.F, 
        DOM.sliders.r,
        DOM.sliders.simF, // NEW
        DOM.sliders.simR, // NEW
        DOM.sliders.simT  // NEW
    ];
    
    goldSliders.forEach(slider => {
        if (!slider) return; // Safety check
        const value = (slider.value - slider.min) / (slider.max - slider.min) * 100;
        slider.style.background = `linear-gradient(to right, #edb926 0%, #edb926 ${value}%, #E0E0E0 ${value}%, #E0E0E0 100%)`;
    });
}

// Init
window.addEventListener('DOMContentLoaded', () => {
    initCharts();
    updateDashboard();
    updateSliderTracks();

    // Add input listeners to update slider track colors
    Object.values(DOM.sliders).forEach(slider => {
        slider.addEventListener('input', updateSliderTracks);
    });

    // Simpler resize handling: call Chart.resize() on window resize
    window.addEventListener('resize', () => {
        if (structureChartInstance) structureChartInstance.resize();
        if (transferChartInstance) transferChartInstance.resize();
    });
});

// ==========================================
// 7. NAVIGATION & MARKET SIMULATION
// ==========================================

// A. Handle Sidebar Navigation
document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();

        // 1. Remove active class from all nav items
        document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
        // 2. Add active to clicked item
        e.currentTarget.classList.add('active');

        // 3. Show/Hide Sections
        const text = e.currentTarget.innerText.trim();
        const dashboard = document.querySelector('.dashboard-container main > section.analysis-grid'); // Main Dash
        const kpi = document.querySelector('.kpi-grid');
        const insights = document.querySelector('.insight-row');
        const simSection = document.getElementById('section-market-sim');
        const memoSection = document.getElementById('section-board-memo');

        // Default: hide both optional sections
        if (simSection) simSection.style.display = 'none';
        if (memoSection) memoSection.style.display = 'none';

        if (text.includes("Dashboard")) {
            // Show Dashboard, Hide Sim & Memo
            kpi.style.display = 'grid';
            if (dashboard) dashboard.style.display = 'grid';
            if (insights) insights.style.display = 'block';
        } else if (text.includes("Market Sim")) {
            // Hide Dashboard, Show Sim
            if (kpi) kpi.style.display = 'none';
            if (dashboard) dashboard.style.display = 'none';
            if (insights) insights.style.display = 'none';
            if (simSection) {
                simSection.style.display = 'block';
                runSimulation(); // Auto-run sim when tab opens
            }
        } else if (text.includes("Board") || text.includes("Memo")) {
            // Hide Dashboard and Sim, show Board Memo
            if (kpi) kpi.style.display = 'none';
            if (dashboard) dashboard.style.display = 'none';
            if (insights) insights.style.display = 'none';
            if (memoSection) {
                memoSection.style.display = 'block';
                // Ensure memo content reflects current inputs
                if (typeof updateBoardMemo === 'function') updateBoardMemo();
            }
        }
    });
});

// B. Run The Heatmap Simulation
function runSimulation() {
    const grid = document.getElementById('heatmap-grid');
    grid.innerHTML = ''; // Clear old grid

    // Ranges for Stress Test
    const minAsset = 60;  // Start at $60M (Deep distress)
    const maxAsset = 140; // End at $140M (Healthy)
    const minVol = 0.20;  // 20% Volatility
    const maxVol = 0.90;  // 90% Volatility
    
    const steps = 10; // 10x10 Grid
    
    // Y-Axis Loop (Volatility - High to Low)
    for (let row = steps - 1; row >= 0; row--) {
        const currentVol = minVol + (row / (steps - 1)) * (maxVol - minVol);
        
        // X-Axis Loop (Asset Value - Low to High)
        for (let col = 0; col < steps; col++) {
            const currentAsset = minAsset + (col / (steps - 1)) * (maxAsset - minAsset);
            
            // Run Merton Model for this specific cell
            // We use the Global State for Time (T), Face (F), Rate (r) to keep context
            const result = MathLib.calculateMerton(currentAsset, state.F, state.T, state.r, currentVol);
            
            // Create the Box
            const box = document.createElement('div');
            box.className = 'heat-box';
            
            // Color Logic (Green -> Yellow -> Red)
            const prob = result.ProbDefault;
            let color = '';
            
            if (prob < 0.10) color = '#E6F4EA'; // Very Safe
            else if (prob < 0.30) color = '#A8DAB5'; // Safe
            else if (prob < 0.50) color = '#FCE08D'; // Warning
            else if (prob < 0.70) color = '#F4B400'; // Danger
            else color = '#D93025'; // Insolvent
            
            box.style.backgroundColor = color;
            box.style.opacity = 0.8;
            
            // Tooltip Data
            const tooltipText = `V: $${Math.round(currentAsset)}M | σ: ${Math.round(currentVol*100)}% | Def: ${(prob*100).toFixed(1)}%`;
            box.setAttribute('data-tooltip', tooltipText);
            
            grid.appendChild(box);
        }
    }
}

// Syncs Simulation Inputs with Main Dashboard Inputs
function syncSim(param) {
    if (param === 'face') {
        // User moved Sim Face Slider -> Update State & Main Slider
        state.F = parseFloat(DOM.sliders.simF.value);
        DOM.sliders.F.value = state.F;
    } 
    else if (param === 'rate') {
        state.r = parseFloat(DOM.sliders.simR.value) / 100;
        DOM.sliders.r.value = (state.r * 100).toFixed(1);
    }
    else if (param === 'time') {
        state.T = parseFloat(DOM.sliders.simT.value);
        DOM.sliders.T.value = state.T;
    }

    // Update Main Dashboard (so it's ready when you switch back)
    updateDashboard(); 
    
    // Auto-Run Simulation (Optional: Remove if you only want button click)
    runSimulation(); 
}

// ==========================================
// 8. BOARD MEMO LOGIC
// ==========================================

let memoViewMode = 'base'; // 'base' or 'singularity'

function setMemoView(mode) {
    memoViewMode = mode;
    
    // Update Toggle Buttons visual state
    document.querySelectorAll('.memo-toggle').forEach(btn => btn.classList.remove('active'));
    if (mode === 'base') document.querySelector('button[onclick="setMemoView(\'base\')"]').classList.add('active');
    else document.querySelector('button[onclick="setMemoView(\'singularity\')"]').classList.add('active');

    updateBoardMemo();
}

function updateBoardMemo() {
    // 1. Determine Parameters based on View Mode
    // If 'base', use Status Quo (40%). If 'singularity', use 70%.
    // NOTE: We use the current V, F, r, T from global state, but override Sigma for the view.
    
    const simSigma = (memoViewMode === 'base') ? 0.40 : 0.70;
    const simResults = MathLib.calculateMerton(state.V, state.F, state.T, state.r, simSigma);
    
    // Base case for wealth transfer comparison (always 40%)
    const baseResults = MathLib.calculateMerton(state.V, state.F, state.T, state.r, 0.40);

    // 2. Update Header Date
    const today = new Date();
    document.getElementById('memo-date').innerText = today.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

    // 3. Update Executive Summary Stats
    const prob = (simResults.ProbDefault * 100).toFixed(1);
    document.getElementById('memo-prob').innerText = `${prob}%`;
    
    const zoneSpan = document.getElementById('memo-zone');
    if (simResults.ProbDefault > 0.50) {
        zoneSpan.innerText = "INSOLVENCY ZONE";
        zoneSpan.className = "highlight-red";
    } else if (simResults.ProbDefault > 0.20) {
        zoneSpan.innerText = "Distressed Zone";
        zoneSpan.className = "highlight-red"; // Keep red for warning
    } else {
        zoneSpan.innerText = "Safe Zone";
        zoneSpan.className = "tag-green";
    }

    // 4. Update Debt Buyback Section
    document.getElementById('memo-vol').innerText = `${simSigma * 100}%`;
    
    const debtPriceRaw = simResults.Debt / state.F; // e.g. 0.785
    const debtPriceCents = (debtPriceRaw * 100).toFixed(1);
    document.getElementById('memo-debt-price').innerText = `${debtPriceCents} cents`;

    // Arbitrage Calculation (Model - 75)
    const arbGap = debtPriceRaw - 0.75;
    const arbGainMillions = (arbGap * state.F).toFixed(1); // Total $ gain
    
    const buybackBox = document.getElementById('memo-buyback-box');
    
    if (arbGap > 0) {
        document.getElementById('memo-arb-gain').innerText = `$${arbGainMillions}M`;
        buybackBox.innerHTML = `
            <strong>RECOMMENDATION: <span class="tag-green">EXECUTE BUYBACK</span></strong><br>
            The market is underpricing our debt. Repurchasing at 75¢ generates an immediate arbitrage gain of 
            <strong class="tag-green">$${arbGainMillions}M</strong> for shareholders.
        `;
        buybackBox.className = "memo-callout"; // Green theme
    } else {
        buybackBox.innerHTML = `
            <strong>RECOMMENDATION: <span class="tag-red">DO NOT BUY</span></strong><br>
            The market price (75¢) is expensive relative to our model fair value (${debtPriceCents}¢). 
            Buying back debt now would destroy shareholder value.
        `;
        buybackBox.className = "memo-callout danger"; // Red theme
    }

    // 5. Update Singularity Section (Wealth Transfer)
    // Singularity is comparing 70% vs 40%
    // If we are currently Viewing 'singularity', the numbers show the outcome.
    // If we are Viewing 'base', we project what WOULD happen.
    
    const singResults = MathLib.calculateMerton(state.V, state.F, state.T, state.r, 0.70);
    const wealthTransfer = (singResults.Equity - baseResults.Equity).toFixed(1);
    const newProb = (singResults.ProbDefault * 100).toFixed(1);

    document.getElementById('memo-transfer').innerText = `$${wealthTransfer}M`;
    document.getElementById('memo-new-prob').innerText = `${newProb}%`;
}

// Hook into the main update loop so Memo stays fresh if sliders move
// Add this line to the end of your existing updateDashboard() function:
// updateBoardMemo();