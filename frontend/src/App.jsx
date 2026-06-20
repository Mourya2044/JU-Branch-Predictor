import { useEffect, useMemo, useState } from 'react'

function App() {
  const [rank, setRank] = useState('');
  const [category, setCategory] = useState('General');
  const [quota, setQuota] = useState('HS');

  const [hasPredicted, setHasPredicted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const [rawBranchesMap, setRawBranchesMap] = useState({});
  const [availableBranches, setAvailableBranches] = useState([]);
  const [selectedBranches, setSelectedBranches] = useState([]);
  const [selectedRound, setSelectedRound] = useState('All');

  const [historyData, setHistoryData] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Raw WBJEE dataset states
  const [rawWbjeeData, setRawWbjeeData] = useState([]);
  const [rawWbjeeLoading, setRawWbjeeLoading] = useState(false);
  const [filterCaste, setFilterCaste] = useState('All');
  const [filterBranch, setFilterBranch] = useState('All');
  const [filterYear, setFilterYear] = useState('All');
  const [filterRound, setFilterRound] = useState('All');
  const [filterQuota, setFilterQuota] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  // Fetch full raw dataset on mount
  useEffect(() => {
    const loadRawData = async () => {
      setRawWbjeeLoading(true);
      try {
        const response = await fetch('/raw-data');
        const data = await response.json();
        setRawWbjeeData(data.raw_data || []);
      } catch (err) {
        console.error('Failed to load raw WBJEE data:', err);
      } finally {
        setRawWbjeeLoading(false);
      }
    };
    loadRawData();
  }, []);

  // Compute unique filter lists from raw data
  const uniqueCastes = useMemo(() => {
    const castes = new Set(rawWbjeeData.map(item => item.category));
    return ['All', ...Array.from(castes).sort()];
  }, [rawWbjeeData]);

  const uniqueBranches = useMemo(() => {
    const branches = new Set(rawWbjeeData.map(item => item.branch));
    return ['All', ...Array.from(branches).sort()];
  }, [rawWbjeeData]);

  const uniqueYears = useMemo(() => {
    const years = new Set(rawWbjeeData.map(item => item.year));
    return ['All', ...Array.from(years).sort((a, b) => b - a)];
  }, [rawWbjeeData]);

  const uniqueRounds = useMemo(() => {
    const rounds = new Set(rawWbjeeData.map(item => item.round));
    return ['All', ...Array.from(rounds).sort()];
  }, [rawWbjeeData]);

  const uniqueQuotas = useMemo(() => {
    const quotas = new Set(rawWbjeeData.map(item => item.quota));
    return ['All', ...Array.from(quotas).sort()];
  }, [rawWbjeeData]);

  // Derived filter logic
  const filteredWbjeeData = useMemo(() => {
    return rawWbjeeData.filter(item => {
      if (filterCaste !== 'All' && item.category !== filterCaste) return false;
      if (filterBranch !== 'All' && item.branch !== filterBranch) return false;
      if (filterYear !== 'All' && String(item.year) !== String(filterYear)) return false;
      if (filterRound !== 'All' && item.round !== filterRound) return false;
      if (filterQuota !== 'All' && item.quota !== filterQuota) return false;
      if (searchTerm.trim() !== '') {
        const query = searchTerm.toLowerCase();
        const branchMatch = item.branch.toLowerCase().includes(query);
        const categoryMatch = item.category.toLowerCase().includes(query);
        return branchMatch || categoryMatch;
      }
      return true;
    });
  }, [rawWbjeeData, filterCaste, filterBranch, filterYear, filterRound, filterQuota, searchTerm]);

  // Pagination logic
  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredWbjeeData.slice(startIndex, startIndex + pageSize);
  }, [filteredWbjeeData, currentPage, pageSize]);

  const totalPages = Math.ceil(filteredWbjeeData.length / pageSize);

  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) {
      setCurrentPage(totalPages);
    } else if (totalPages === 0) {
      setCurrentPage(1);
    }
  }, [filteredWbjeeData.length, totalPages, currentPage]);

  useEffect(() => {
    const controller = new AbortController();

    const loadHistory = async () => {
      setHistoryLoading(true);
      try {
        const response = await fetch(
          `/history?category=${encodeURIComponent(category)}&quota=${encodeURIComponent(quota)}&limit=8`,
          { signal: controller.signal }
        );
        const data = await response.json();
        setHistoryData(data.history || []);
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Failed to load history data:', err);
          setHistoryData([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setHistoryLoading(false);
        }
      }
    };

    loadHistory();

    return () => controller.abort();
  }, [category, quota]);

  const handlePredict = async (e) => {
    e.preventDefault();
    if (!rank || isNaN(rank)) return;

    setIsLoading(true);
    try {
      const response = await fetch('/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rank: parseInt(rank),
          category,
          quota
        })
      });

      const data = await response.json();
      const predictions = data.predictions || [];

      const branchesMap = {};
      const branchesSet = new Set();

      predictions.forEach(item => {
        if (!branchesMap[item.branch]) {
          branchesMap[item.branch] = [];
        }

        branchesMap[item.branch].push({ ...item });
        branchesSet.add(item.branch);
      });

      Object.keys(branchesMap).forEach(branchName => {
        const sortOrder = { 'Round 1': 1, 'Round 2': 2, 'Final': 3 };
        branchesMap[branchName].sort((a, b) => (sortOrder[a.round] || 99) - (sortOrder[b.round] || 99));
      });

      setRawBranchesMap(branchesMap);
      setAvailableBranches(Array.from(branchesSet).sort());
      setSelectedBranches([]);
      setSelectedRound('All');
      setHasPredicted(true);
    } catch (err) {
      console.error('Prediction failed:', err);
      alert('Failed to connect to prediction engine. Is the backend running?');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleBranch = (branchName) => {
    if (selectedBranches.includes(branchName)) {
      setSelectedBranches(selectedBranches.filter(b => b !== branchName));
    } else {
      setSelectedBranches([...selectedBranches, branchName]);
    }
  };

  const getFilteredResults = () => {
    const categories = {
      'Safe': [],
      'Very Likely': [],
      'Likely': [],
      'Dream': [],
      'Unlikely': []
    };

    Object.keys(rawBranchesMap).forEach(branchName => {
      if (selectedBranches.length > 0 && !selectedBranches.includes(branchName)) {
        return;
      }

      const rounds = rawBranchesMap[branchName];
      let relevantRounds = rounds;

      if (selectedRound !== 'All') {
        relevantRounds = rounds.filter(r => r.round === selectedRound);
      }

      if (relevantRounds.length === 0) return;

      const bestRound = relevantRounds.reduce((prev, current) =>
        (prev.probability > current.probability) ? prev : current
      );

      const branchData = { name: branchName, rounds: relevantRounds, bestRound };

      if (categories[bestRound.chance]) {
        categories[bestRound.chance].push(branchData);
      }
    });

    const sortByProb = (a, b) => b.bestRound.probability - a.bestRound.probability;

    Object.keys(categories).forEach(key => {
      categories[key].sort(sortByProb);
    });

    return categories;
  };

  const renderCard = (branch, index) => {
    const formatRank = (value) => (value == null ? '—' : Number(value).toLocaleString('en-IN'));

    return (
      <article key={index} className="bento-box branch-card">
        <div className="branch-header">
          <div>
            <div className="branch-name">{branch.name}</div>
            <div className="branch-meta">Round-wise forecast based on the selected profile</div>
          </div>
          <div className="likely-badge">{branch.bestRound.probability.toFixed(1)}% Match</div>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>RND</th>
              <th>Probability</th>
              <th>OR</th>
              <th>CR</th>
              <th>Chance</th>
            </tr>
          </thead>
          <tbody>
            {branch.rounds.map((r, i) => (
              <tr key={i} className={r.chance === 'Safe' || r.chance === 'Very Likely' ? 'highlight' : ''}>
                <td>{r.round.replace('Round ', 'R')}</td>
                <td>{r.percentage?.toFixed(1) ?? r.probability.toFixed(1)}%</td>
                <td>{formatRank(r.predicted_or)}</td>
                <td>{formatRank(r.predicted_cr)}</td>
                <td>{r.chance}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </article>
    );
  };

  const cats = ['General', 'SC', 'ST', 'OBC', 'TFW', 'General-PwD'];
  const displayResults = getFilteredResults();

  return (
    <div className="app-layout branded-layout">
      <main className="data-pane full-width">
        <section className="hero-panel hero-panel-wide">
          <div className="hero-copy-stack">
            <div className="brand-header hero-brand">
              <p className="brand-kicker">Student-led admissions guide</p>
              <h1>JU <span>FORECAST</span></h1>
              <p>Real WBJEE data. Clearer cutoffs. Faster decisions.</p>
            </div>

            <p className="hero-copy">Forecast branch chances, compare them with past year actual cutoffs, and refine by round or branch without leaving the page.</p>

            <div className="sidebar-flag-row hero-flags">
              <span className="sidebar-flag">Live model</span>
              <span className="sidebar-flag accent">Past year data</span>
            </div>
          </div>
        </section>

        <section className="panel-card console-card">
          <div className="section-heading console-heading">
            <div>
              <p className="section-kicker">Prediction console</p>
              <h3>Enter your profile</h3>
            </div>
            <p className="section-description">Use the controls below to generate a forecast and reveal the matching history data.</p>
          </div>

          <div className="console-grid">
            <form className="control-form console-form" onSubmit={handlePredict}>
              <div className="input-block">
                <label>WBJEE Rank</label>
                <input
                  type="number"
                  placeholder="e.g. 450"
                  value={rank}
                  onChange={e => setRank(e.target.value)}
                  required
                  min="1"
                />
              </div>

              <div className="input-row">
                <div className="input-block">
                  <label>Category</label>
                  <select value={category} onChange={e => setCategory(e.target.value)}>
                    {cats.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>

                <div className="input-block">
                  <label>Quota</label>
                  <select value={quota} onChange={e => setQuota(e.target.value)}>
                    <option value="HS">HS</option>
                    <option value="AI">AI</option>
                  </select>
                </div>
              </div>

              <button type="submit" className="brutal-btn" disabled={isLoading}>
                {isLoading ? 'Computing...' : 'Execute Analysis'}
              </button>
            </form>

            <div className="filters-card">
              <div className="filters-card-head">
                <p className="sidebar-card-title">Refine results</p>
                {selectedBranches.length > 0 && (
                  <button type="button" className="text-btn" onClick={() => setSelectedBranches([])}>Clear branch filters</button>
                )}
              </div>

              <div className="filters-container compact">
                <div className="input-block">
                  <label>Target Round</label>
                  <div className="chip-group">
                    {['All', 'Round 1', 'Round 2', 'Final'].map(r => (
                      <button
                        key={r}
                        type="button"
                        className={`toggle-chip ${selectedRound === r ? 'active' : ''}`}
                        onClick={() => setSelectedRound(r)}
                      >
                        {r.replace('Round ', 'R')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="input-block">
                  <label>Branch Filters</label>
                  <div className="chip-group small">
                    {availableBranches.map(b => (
                      <button
                        key={b}
                        type="button"
                        className={`toggle-chip ${selectedBranches.includes(b) ? 'active' : ''}`}
                        onClick={() => toggleBranch(b)}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="panel-card">
          <div className="section-heading">
            <div>
              <p className="section-kicker">Prediction engine</p>
              <h3>Branch forecast</h3>
            </div>
            <p className="section-description">Sorted by confidence, with round-wise OR/CR and a percentage score for quick reading.</p>
          </div>

          {!hasPredicted ? (
            <div className="empty-state compact">
              <div className="empty-shape"></div>
              <h2>Awaiting Data</h2>
              <p>Enter your rank to initialize the model and see your branch forecast.</p>
            </div>
          ) : Object.values(displayResults).every(arr => arr.length === 0) ? (
            <div className="empty-state compact">
              <h2>No Data Matches</h2>
              <p>Adjust your parameters to broaden the scope.</p>
            </div>
          ) : (
            <div className="bento-grid">
              {displayResults['Safe'].length > 0 && (
                <div className="bento-section">
                  <h3 className="section-title safe-text">Safe (≥90%)</h3>
                  <div className="bento-row">
                    {displayResults['Safe'].map((b, i) => renderCard(b, i))}
                  </div>
                </div>
              )}

              {displayResults['Very Likely'].length > 0 && (
                <div className="bento-section">
                  <h3 className="section-title safe-text" style={{ opacity: 0.85 }}>Very Likely (70-89%)</h3>
                  <div className="bento-row">
                    {displayResults['Very Likely'].map((b, i) => renderCard(b, i))}
                  </div>
                </div>
              )}

              {displayResults['Likely'].length > 0 && (
                <div className="bento-section">
                  <h3 className="section-title borderline-text">Likely (50-69%)</h3>
                  <div className="bento-row">
                    {displayResults['Likely'].map((b, i) => renderCard(b, i))}
                  </div>
                </div>
              )}

              {displayResults['Dream'].length > 0 && (
                <div className="bento-section">
                  <h3 className="section-title borderline-text" style={{ opacity: 0.85 }}>Dream (30-49%)</h3>
                  <div className="bento-row">
                    {displayResults['Dream'].map((b, i) => renderCard(b, i))}
                  </div>
                </div>
              )}

              {displayResults['Unlikely'].length > 0 && (
                <div className="bento-section">
                  <h3 className="section-title tough-text">Unlikely (&lt;30%)</h3>
                  <div className="bento-row">
                    {displayResults['Unlikely'].map((b, i) => renderCard(b, i))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="panel-card">
          <div className="section-heading explorer-heading">
            <div>
              <p className="section-kicker">Complete Dataset</p>
              <h3>WBJEE Cutoff Explorer</h3>
            </div>
            <p className="section-description">
              Browse, search, and filter the complete dataset of actual past year cutoff ranks.
            </p>
          </div>

          {/* Filter Controls */}
          <div className="explorer-filters">
            <div className="input-block">
              <label>Search Branch / Caste</label>
              <input
                type="text"
                placeholder="e.g. Computer Science"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="input-block">
              <label>Caste (Category)</label>
              <select
                value={filterCaste}
                onChange={e => setFilterCaste(e.target.value)}
              >
                {uniqueCastes.map(c => (
                  <option key={c} value={c}>{c === 'All' ? 'All Castes' : c}</option>
                ))}
              </select>
            </div>
            <div className="input-block">
              <label>Target Branch</label>
              <select
                value={filterBranch}
                onChange={e => setFilterBranch(e.target.value)}
              >
                {uniqueBranches.map(b => (
                  <option key={b} value={b}>{b === 'All' ? 'All Branches' : b}</option>
                ))}
              </select>
            </div>
            <div className="input-block">
              <label>Year</label>
              <select
                value={filterYear}
                onChange={e => setFilterYear(e.target.value)}
              >
                {uniqueYears.map(y => (
                  <option key={y} value={y}>{y === 'All' ? 'All Years' : y}</option>
                ))}
              </select>
            </div>
            <div className="input-block">
              <label>Round</label>
              <select
                value={filterRound}
                onChange={e => setFilterRound(e.target.value)}
              >
                {uniqueRounds.map(r => (
                  <option key={r} value={r}>{r === 'All' ? 'All Rounds' : r}</option>
                ))}
              </select>
            </div>
            <div className="input-block">
              <label>Quota</label>
              <select
                value={filterQuota}
                onChange={e => setFilterQuota(e.target.value)}
              >
                {uniqueQuotas.map(q => (
                  <option key={q} value={q}>{q === 'All' ? 'All Quotas' : q}</option>
                ))}
              </select>
            </div>
          </div>

          {rawWbjeeLoading ? (
            <div className="empty-state compact">
              <h2>Loading raw WBJEE data...</h2>
            </div>
          ) : filteredWbjeeData.length === 0 ? (
            <div className="empty-state compact">
              <h2>No records found</h2>
              <p>Try adjusting your search query or filter options.</p>
            </div>
          ) : (
            <div>
              <div className="explorer-table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Year</th>
                      <th>Round</th>
                      <th>Branch</th>
                      <th>Caste/Category</th>
                      <th>Quota</th>
                      <th>Opening Rank</th>
                      <th>Closing Rank</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedData.map((item, index) => (
                      <tr key={index}>
                        <td className="highlight-cell">{item.year}</td>
                        <td>{item.round}</td>
                        <td className="branch-cell">{item.branch}</td>
                        <td>
                          <span className="sidebar-flag category-badge">
                            {item.category}
                          </span>
                        </td>
                        <td>{item.quota}</td>
                        <td className="rank-cell">{Number(item.opening_rank).toLocaleString('en-IN')}</td>
                        <td className="rank-cell closing-cell">
                          {Number(item.closing_rank).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="explorer-pagination">
                  <div className="pagination-info">
                    Showing <span>{(currentPage - 1) * pageSize + 1}</span> to <span>{Math.min(currentPage * pageSize, filteredWbjeeData.length)}</span> of <span>{filteredWbjeeData.length}</span> records
                  </div>

                  <div className="pagination-controls">
                    <button
                      type="button"
                      className="toggle-chip"
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    >
                      Previous
                    </button>

                    <span className="pagination-pages">
                      Page {currentPage} of {totalPages}
                    </span>

                    <button
                      type="button"
                      className="toggle-chip"
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="info-grid">
          <article className="info-card">
            <p className="section-kicker">About us</p>
            <h3>Student organisation behind the tool</h3>
            <p>JU Forecast is a student-built admissions guide created to make WBJEE branch exploration easier, more transparent, and less stressful for applicants.</p>
          </article>

          <article className="info-card">
            <p className="section-kicker">Helpdesk</p>
            <h3>Need help reading the results?</h3>
            <ul>
              <li>Use your expected rank, category, and quota to generate the forecast.</li>
              <li>Compare the prediction with the past year actual cutoffs below.</li>
              <li>Use branch filters and round filters to narrow the list.</li>
            </ul>
          </article>

          <article className="info-card">
            <p className="section-kicker">Contact us</p>
            <h3>Get in touch</h3>
            <p>Email: support@jeforecast.in</p>
            <p>WhatsApp: +91 90000 00000</p>
            <p>Campus desk: Student Activity Centre, JU</p>
          </article>
        </section>
      </main>
    </div>
  )
}

export default App