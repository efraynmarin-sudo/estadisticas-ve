document.addEventListener('DOMContentLoaded', () => {
    let currentModule = 'censo';
    let chartInstance = null;
    let pieInstance = null;

    const moduleButtons = document.querySelectorAll('#module-buttons .btn');
    const filtersContainer = document.getElementById('dynamic-filters');
    const chartTitle = document.getElementById('chart-title');

    const filterNames = {
        'Entidad Federal': 'Estado',
        'Municipio': 'Municipio',
        'Parroquia': 'Parroquia',
        'genero': 'Género',
        'anio': 'Año',
        'parroquia': 'Parroquia',
        'estado': 'Estado',
        'edad': 'Edad'
    };

    loadModule(currentModule);

    moduleButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            moduleButtons.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            currentModule = e.target.getAttribute('data-module');
            loadModule(currentModule);
        });
    });

    async function loadModule(module) {
        filtersContainer.innerHTML = '<div class="text-center"><div class="spinner-border text-primary" role="status"></div></div>';
        
        try {
            const response = await fetch(`/api/options/${module}`);
            const options = await response.json();
            
            buildFilters(options, module);
            updateDataAndChart();
        } catch (error) {
            console.error('Error loading options:', error);
            filtersContainer.innerHTML = '<div class="alert alert-danger">Error cargando filtros</div>';
        }
    }

    function buildFilters(optionsData, module) {
        filtersContainer.innerHTML = '';
        
        Object.keys(optionsData).forEach(filterKey => {
            const options = optionsData[filterKey];
            const div = document.createElement('div');
            div.className = 'mb-3';
            
            const label = document.createElement('label');
            label.className = 'form-label text-light fw-semibold';
            label.textContent = filterNames[filterKey] || filterKey;
            
            const select = document.createElement('select');
            select.className = 'form-select form-select-sm shadow-sm';
            select.name = filterKey;
            
            const defaultOpt = document.createElement('option');
            defaultOpt.value = 'Todos';
            defaultOpt.textContent = 'Todos';
            select.appendChild(defaultOpt);
            
            options.forEach(opt => {
                const option = document.createElement('option');
                option.value = opt;
                option.textContent = opt;
                select.appendChild(option);
            });
            
            select.addEventListener('change', async (e) => {
                const changedFilter = e.target.name;
                const form = document.getElementById('filters-form');
                
                // Reset lower level hierarchy for cascading
                if (changedFilter === 'Entidad Federal') {
                    if(form.elements['Municipio']) form.elements['Municipio'].value = 'Todos';
                    if(form.elements['Parroquia']) form.elements['Parroquia'].value = 'Todos';
                } else if (changedFilter === 'Municipio') {
                    if(form.elements['Parroquia']) form.elements['Parroquia'].value = 'Todos';
                }
                
                await updateOptions();
                await updateDataAndChart();
            });
            
            div.appendChild(label);
            div.appendChild(select);
            filtersContainer.appendChild(div);
        });
    }

    async function updateOptions() {
        const form = document.getElementById('filters-form');
        const formData = new FormData(form);
        const params = new URLSearchParams();
        
        for (let [key, value] of formData.entries()) {
            if (value !== 'Todos') {
                params.append(key, value);
            }
        }
        
        try {
            const response = await fetch(`/api/options/${currentModule}?${params.toString()}`);
            const newOptions = await response.json();
            
            Object.keys(newOptions).forEach(filterKey => {
                const select = form.elements[filterKey];
                if (select) {
                    const currentValue = select.value;
                    select.innerHTML = '<option value="Todos">Todos</option>';
                    newOptions[filterKey].forEach(opt => {
                        const option = document.createElement('option');
                        option.value = opt;
                        option.textContent = opt;
                        select.appendChild(option);
                    });
                    // Restore previous value if it exists in the new options
                    const stringOptions = newOptions[filterKey].map(String);
                    if (stringOptions.includes(String(currentValue)) || currentValue === 'Todos') {
                        select.value = currentValue;
                    } else {
                        select.value = 'Todos';
                    }
                }
            });
        } catch (error) {
            console.error('Error updating cascaded options:', error);
        }
    }

    async function updateDataAndChart() {
        const form = document.getElementById('filters-form');
        const formData = new FormData(form);
        const params = new URLSearchParams();
        const filters = Object.fromEntries(formData);
        
        for (let [key, value] of formData.entries()) {
            if (value !== 'Todos') {
                params.append(key, value);
            }
        }
        
        try {
            const response = await fetch(`/api/data/${currentModule}?${params.toString()}`);
            const data = await response.json();
            
            // Render Primary Chart (Chart.js)
            renderPrimaryChart(data, currentModule, filters);
            // Render Pie Chart (Highcharts 3D)
            renderPieChart(data, currentModule, filters);
            
            // Filter data for the table
            let tableData = data;
            if (currentModule !== 'censo') {
                if (filters.genero && filters.genero !== 'Todos') {
                    tableData = data.filter(d => d.genero === filters.genero);
                } else {
                    tableData = data.filter(d => d.genero === 'Total');
                    if (tableData.length === 0) tableData = data;
                }
            }
            renderTable(tableData, currentModule);
        } catch (error) {
            console.error('Error loading data:', error);
        }
    }

    function renderPrimaryChart(data, module, filters) {
        const ctx = document.getElementById('primaryChart').getContext('2d');
        if (chartInstance) {
            chartInstance.destroy();
        }

        if (!data || data.length === 0) {
            chartTitle.textContent = "Visualización de Datos - Sin resultados";
            return;
        }

        const colors = [
            'rgba(59, 130, 246, 0.8)', // blue
            'rgba(236, 72, 153, 0.8)', // pink
            'rgba(16, 185, 129, 0.8)', // emerald
            'rgba(245, 158, 11, 0.8)', // amber
            'rgba(139, 92, 246, 0.8)'  // purple
        ];

        let chartConfig = {};
        
        // Filter out 'Total' for chart if needed, or use the exact tableData
        let cData = data;
        if (module !== 'censo') {
            if (filters.genero && filters.genero !== 'Todos') {
                cData = data.filter(d => d.genero === filters.genero);
            } else {
                cData = data.filter(d => d.genero === 'Total');
                if (cData.length === 0) cData = data;
            }
        }

        if (module === 'censo') {
            chartTitle.textContent = "Censo 2011 - Población por Entidad";
            
            chartConfig = {
                type: 'bar',
                data: {
                    labels: cData.map(d => d.estado),
                    datasets: [{
                        label: 'Total Población',
                        data: cData.map(d => d.total),
                        backgroundColor: colors[0],
                        borderRadius: 4
                    }]
                },
                options: getCommonOptions()
            };

        } else if (module === 'edad') {
            if (filters.edad && filters.edad !== 'Todos') {
                chartTitle.textContent = `Evolución de Población (Edad ${filters.edad})`;
                const years = [...new Set(cData.map(d => d.anio))].sort();
                const popData = years.map(y => {
                    return cData.filter(d => d.anio === y).reduce((acc, curr) => acc + curr.poblacion, 0);
                });
                
                chartConfig = {
                    type: 'line',
                    data: {
                        labels: years,
                        datasets: [{
                            label: `Población`,
                            data: popData,
                            borderColor: colors[2],
                            backgroundColor: 'rgba(16, 185, 129, 0.2)',
                            fill: true,
                            tension: 0.4
                        }]
                    },
                    options: getCommonOptions()
                };
            } else {
                chartTitle.textContent = `Proyección por Edad Simple ${filters.anio && filters.anio !== 'Todos' ? '(' + filters.anio + ')' : ''}`;
                const ages = [...new Set(cData.map(d => d.edad))];
                ages.sort((a, b) => {
                    if (a === '100 y Más') return 1;
                    if (b === '100 y Más') return -1;
                    return parseInt(a) - parseInt(b);
                });

                const ds = {
                    label: 'Población',
                    data: ages.map(age => {
                        return cData.filter(d => d.edad == age).reduce((acc, curr) => acc + curr.poblacion, 0);
                    }),
                    borderColor: colors[2],
                    backgroundColor: 'rgba(16, 185, 129, 0.2)',
                    fill: true,
                    tension: 0.4
                };

                chartConfig = {
                    type: 'line',
                    data: { labels: ages, datasets: [ds] },
                    options: getCommonOptions()
                };
            }

        } else if (module === 'caracas' || module === 'nacional') {
            const locKey = module === 'caracas' ? 'parroquia' : 'estado';
            
            if (filters.anio && filters.anio !== 'Todos') {
                chartTitle.textContent = `Proyección ${module === 'caracas' ? 'Caracas' : 'Nacional'} - Población Año ${filters.anio}`;
                const locations = [...new Set(cData.map(d => d[locKey]))];
                const popData = locations.map(loc => {
                    return cData.filter(d => d[locKey] === loc).reduce((acc, curr) => acc + curr.poblacion, 0);
                });

                chartConfig = {
                    type: 'bar',
                    data: {
                        labels: locations,
                        datasets: [{
                            label: 'Población',
                            data: popData,
                            backgroundColor: colors[0],
                            borderRadius: 4
                        }]
                    },
                    options: getCommonOptions()
                };
            } else {
                chartTitle.textContent = `Proyección ${module === 'caracas' ? 'Caracas' : 'Nacional'} - Población por Año`;
                const years = [...new Set(cData.map(d => d.anio))].sort();
                const locations = [...new Set(cData.map(d => d[locKey]))];
                
                const datasets = locations.slice(0, 10).map((loc, i) => {
                    return {
                        label: loc,
                        data: years.map(y => {
                            const rec = cData.find(d => d.anio === y && d[locKey] === loc);
                            return rec ? rec.poblacion : 0;
                        }),
                        borderColor: colors[i % colors.length],
                        backgroundColor: colors[i % colors.length],
                        tension: 0.4,
                        borderWidth: 2,
                        pointRadius: 0
                    };
                });

                chartConfig = {
                    type: 'line',
                    data: { labels: years, datasets: datasets },
                    options: getCommonOptions()
                };
            }
        }

        chartInstance = new Chart(ctx, chartConfig);
    }

    function renderPieChart(data, module, filters) {
        if (!data || data.length === 0) {
            document.getElementById('pieChart').innerHTML = '<p class="text-muted text-center mt-5">Sin resultados</p>';
            return;
        }

        let hombres = 0;
        let mujeres = 0;

        if (module === 'censo') {
            hombres = data.reduce((sum, d) => sum + (d.hombres || 0), 0);
            mujeres = data.reduce((sum, d) => sum + (d.mujeres || 0), 0);
        } else {
            hombres = data.filter(d => d.genero === 'Hombres').reduce((sum, d) => sum + d.poblacion, 0);
            mujeres = data.filter(d => d.genero === 'Mujeres').reduce((sum, d) => sum + d.poblacion, 0);
        }

        if (hombres === 0 && mujeres === 0) {
            document.getElementById('pieChart').innerHTML = '<p class="text-muted text-center mt-5">No hay datos de género</p>';
            return;
        }

        let pieData = [];
        if (filters.genero === 'Hombres') {
            pieData = [
                { name: 'Hombres (Seleccionado)', y: hombres, sliced: true, selected: true, color: '#3b82f6' },
                { name: 'Resto (Mujeres)', y: mujeres, color: '#94a3b8' }
            ];
        } else if (filters.genero === 'Mujeres') {
            pieData = [
                { name: 'Resto (Hombres)', y: hombres, color: '#94a3b8' },
                { name: 'Mujeres (Seleccionado)', y: mujeres, sliced: true, selected: true, color: '#ec4899' }
            ];
        } else {
            pieData = [
                { name: 'Hombres', y: hombres, color: '#3b82f6' },
                { name: 'Mujeres', y: mujeres, color: '#ec4899' }
            ];
        }

        if (pieInstance) pieInstance.destroy();

        pieInstance = Highcharts.chart('pieChart', {
            chart: {
                type: 'pie',
                backgroundColor: 'transparent',
                options3d: { enabled: true, alpha: 45, beta: 0 }
            },
            title: { text: null },
            tooltip: {
                pointFormat: '{series.name}: <b>{point.y:,.0f}</b> ({point.percentage:.1f}%)',
                backgroundColor: 'rgba(15, 23, 42, 0.9)',
                style: { color: '#fff' }
            },
            plotOptions: {
                pie: {
                    allowPointSelect: true,
                    cursor: 'pointer',
                    depth: 35,
                    dataLabels: {
                        enabled: true,
                        format: '<b>{point.name}</b>: {point.percentage:.1f} %',
                        style: { color: '#e2e8f0', textOutline: 'none' }
                    }
                }
            },
            series: [{ name: 'Población', data: pieData }],
            credits: { enabled: false }
        });
    }

    function renderTable(data, module) {
        const thead = document.getElementById('data-table-head');
        const tbody = document.getElementById('data-table-body');
        thead.innerHTML = '';
        tbody.innerHTML = '';
        if (!data || data.length === 0) return;
        
        const keys = Object.keys(data[0]);
        const trHead = document.createElement('tr');
        keys.forEach(k => {
            const th = document.createElement('th');
            th.textContent = k.charAt(0).toUpperCase() + k.slice(1);
            trHead.appendChild(th);
        });
        thead.appendChild(trHead);
        
        const limit = Math.min(data.length, 100);
        for (let i = 0; i < limit; i++) {
            const tr = document.createElement('tr');
            keys.forEach(k => {
                const td = document.createElement('td');
                const val = data[i][k];
                if (typeof val === 'number' && k !== 'anio') {
                    td.textContent = val.toLocaleString('es-VE');
                } else {
                    td.textContent = val;
                }
                tr.appendChild(td);
            });
            tbody.appendChild(tr);
        }
        
        if (data.length > 100) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = keys.length;
            td.className = 'text-center text-muted';
            td.textContent = `Mostrando 100 de ${data.length} registros... Ajuste los filtros para ver detalles.`;
            tr.appendChild(td);
            tbody.appendChild(tr);
        }
    }

    function getCommonOptions() {
        return {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { labels: { color: '#e2e8f0', font: { family: 'Inter' } } },
                tooltip: {
                    mode: 'index', intersect: false,
                    backgroundColor: 'rgba(15, 23, 42, 0.9)',
                    titleColor: '#fff', bodyColor: '#cbd5e1',
                    borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1
                }
            },
            scales: {
                x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.05)' } }
            },
            interaction: { mode: 'nearest', axis: 'x', intersect: false }
        };
    }
});
