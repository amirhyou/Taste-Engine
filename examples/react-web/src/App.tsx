import { useState, useCallback, useEffect } from 'react';
import { Engine } from '@taste-engine/core';
import './App.css';

const ITEMS = [
  'Space Coffee',
  'Deep Sea Tea',
  'Mars Wine',
  'Moon Beer',
  'Jupiter Juice',
  'Saturn Soda',
  'Pluto Punch',
  'Venus Vodka',
  'Neptune Nectar',
  'Uranus Upside-down Cake'
];

function App() {
  const [k, setK] = useState(3);
  const [engine] = useState(() => {
    const e = new Engine({ k: 3 });
    e.addItems(ITEMS);
    return e;
  });

  const [nextPair, setNextPair] = useState(() => engine.nextPair());
  const [status, setStatus] = useState(() => engine.status());
  const [voteCount, setVoteCount] = useState(0);
  const [sliderValue, setSliderValue] = useState(0);
  const [halfLife, setHalfLife] = useState(30);
  const [driftRate, setDriftRate] = useState(0.05);
  const [nowOffset, setNowOffset] = useState(0);

  // Update engine K when the state changes
  useEffect(() => {
    engine.setK(k);
    setStatus(engine.status(Date.now() + nowOffset));
    setNextPair(engine.nextPair());
  }, [k, engine, nowOffset]);

  useEffect(() => {
    engine.setDecay({ type: 'exp', halfLifeDays: halfLife });
    engine.setDriftRate(driftRate);
    setStatus(engine.status(Date.now() + nowOffset));
  }, [halfLife, driftRate, engine, nowOffset]);

  const submitChoice = useCallback((result: 'a' | 'b' | 'tie' | 'skip', strength?: number) => {
    const now = Date.now() + nowOffset;
    engine.ingest({
      a: nextPair.a,
      b: nextPair.b,
      result,
      strength,
      t: now
    });

    setNextPair(engine.nextPair());
    setStatus(engine.status(now));
    if (result !== 'skip') {
      setVoteCount(v => v + 1);
    }
    setSliderValue(0); // Reset slider
  }, [nextPair, engine, nowOffset]);

  const handleVote = useCallback(() => {
    // Map slider -1..1 to 'a' vs 'b' with strength
    const result = sliderValue < 0 ? 'a' : sliderValue > 0 ? 'b' : 'tie';
    const strength = Math.abs(sliderValue);
    submitChoice(result, strength);
  }, [sliderValue, submitChoice]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        submitChoice('a', 1.0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        submitChoice('b', 1.0);
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        submitChoice('skip');
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleVote();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submitChoice, handleVote]);

  return (
    <div className="container">
      <header>
        <h1>Taste Engine</h1>
        <p className="subtitle">High-fidelity preference modeling</p>
      </header>

      <main>
        <div className="left-panel">
          <section className="voter-advanced">
            <div className="comparison-display">
              <button
                type="button"
                className={`choice-card clickable ${sliderValue < 0 ? 'active' : ''}`}
                onClick={() => submitChoice('a', 1.0)}
              >
                <span className="label">Option A (←)</span>
                <span className="name">{nextPair.a}</span>
              </button>
              <div className="vs-circle">VS</div>
              <button
                type="button"
                className={`choice-card clickable ${sliderValue > 0 ? 'active' : ''}`}
                onClick={() => submitChoice('b', 1.0)}
              >
                <span className="label">Option B (→)</span>
                <span className="name">{nextPair.b}</span>
              </button>
            </div>

            <div className="slider-container">
              <div className="slider-labels">
                <span>Strongly Prefer A</span>
                <span>Neutral</span>
                <span>Strongly Prefer B</span>
              </div>
              <input
                type="range"
                min="-1"
                max="1"
                step="0.1"
                value={sliderValue}
                onChange={(e) => setSliderValue(parseFloat(e.target.value))}
                className="preference-slider"
              />
              <div className="voter-actions">
                <button className="confirm-btn" onClick={handleVote}>
                  Confirm Preference (Enter)
                </button>
                <button className="secondary-btn skip-btn" onClick={() => submitChoice('skip')}>
                  Skip Pair (S)
                </button>
              </div>
            </div>
          </section>

          <section className="settings">
            <div className="setting-item">
              <label>Target Top K</label>
              <input
                type="number"
                min="1"
                max={ITEMS.length}
                value={k}
                onChange={(e) => setK(parseInt(e.target.value) || 1)}
              />
              <span className="hint">The engine focuses uncertainty reduction on finding the best {k} items.</span>
            </div>

            <div className="setting-item">
              <label>Time Decay (Half-life: {halfLife} days)</label>
              <input
                type="range"
                min="0.1"
                max="365"
                step="0.1"
                value={halfLife}
                onChange={(e) => setHalfLife(parseFloat(e.target.value))}
                className="setting-slider"
              />
              <span className="hint">How fast old votes lose influence. {halfLife < 1 ? 'Aggressive drift detection.' : 'Long-term stability.'}</span>
            </div>

            <div className="setting-item">
              <label>Memory Drift (Rate: {driftRate.toFixed(2)} σ/day)</label>
              <input
                type="range"
                min="0"
                max="2"
                step="0.01"
                value={driftRate}
                onChange={(e) => setDriftRate(parseFloat(e.target.value))}
                className="setting-slider drift"
              />
              <span className="hint">How fast certainty "blurs" over time. {driftRate === 0 ? 'Perfect memory.' : 'Dynamic aging.'}</span>
            </div>

            <div className="setting-item">
              <label>Simulation Control</label>
              <button
                className="secondary-btn"
                onClick={() => setNowOffset(prev => prev + 30 * 24 * 3600 * 1000)}
              >
                ⏩ Fast Forward 1 Month
              </button>
              <button
                className="text-btn"
                onClick={() => setNowOffset(0)}
              >
                Reset Time
              </button>
            </div>
          </section>
        </div>

        <section className="dashboard">
          <div className="status-banner">
            <h2>Real-time Ranking</h2>
            <div className={`pills ${status.canStop ? 'success' : 'waiting'}`}>
              {status.canStop ? '✨ Converged' : '⚖️ Calibrating...'}
            </div>
          </div>

          <div className="ranking-list">
            {status.fullRanking.map((item, idx) => (
              <div key={item} className={`rank-card ${idx < k ? 'in-top-k' : 'outside-k'}`}>
                <span className="idx">#{idx + 1}</span>
                <span className="name">{item}</span>
                {idx < k && <span className="k-badge">Top {k}</span>}
              </div>
            ))}
          </div>

          <div className="metrics-grid">
            <div className="metric">
              <label>Stability (K={k})</label>
              <div className="bar-container">
                <div className="bar" style={{ width: `${status.stability * 100}%` }}></div>
              </div>
              <span className="value">{(status.stability * 100).toFixed(1)}%</span>
            </div>
            <div className="metric">
              <label>Total Votes</label>
              <span className="value">{voteCount}</span>
            </div>
          </div>

          {(status.cycles.length > 0 || status.contested.length > 0) && (
            <div className="insights-box">
              {status.cycles.length > 0 && (
                <div className="insight-item">
                  <strong>Preference Cycles ({status.cycles.length}):</strong>{' '}
                  {status.cycles.map((c) => c.join(' > ')).join(' | ')}
                </div>
              )}
              {status.contested.length > 0 && (
                <div className="insight-item">
                  <strong>Contested near Top {k}:</strong>{' '}
                  {status.contested.join(', ')}
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      <footer>
        <div className="footer-links">
          <span>Gaussian Modeling</span> • <span>Active Learning</span> • <span>Cycle Detection</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
