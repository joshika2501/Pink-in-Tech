
import React, { useState } from 'react';
import { invoke } from '@forge/bridge';
import './LiveDiscoveryPage.css';

const CATEGORIES = [
  'All',
  'Internship',
  'Job',
  'Hackathon',
  'Research',
  'Scholarship',
  'Conference',
  'Competition',
  'Workshop',
];

export default function LiveDiscoveryPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [country, setCountry] = useState('');
  const [provider, setProvider] = useState('both');

  const [results, setResults] = useState([]);
  const [searchInfo, setSearchInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSearch(event) {
    event.preventDefault();

    if (!query.trim()) {
      setError('Enter a keyword to start discovering opportunities.');
      return;
    }

    setLoading(true);
    setError('');
    setResults([]);
    setSearchInfo(null);

    try {
      const response = await invoke('searchLiveOpportunities', {
        query: query.trim(),
        category: category === 'All' ? '' : category,
        country: country.trim(),
        provider,
      });

      if (!response || !Array.isArray(response.results)) {
        throw new Error('The discovery service returned an unexpected response.');
      }

      setResults(response.results);
      setSearchInfo(response);
    } catch (err) {
      setError(
        err?.message ||
        'Unable to complete live discovery. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="live-discovery">
      <section className="live-discovery-header">
        <span className="live-discovery-eyebrow">
          EXPLORE BEYOND THE CATALOGUE
        </span>

        <h2>Live Opportunity Discovery</h2>

        <p>
          Search the wider web for internships, hackathons, research,
          scholarships and other opportunities.
        </p>
      </section>

      <section className="live-discovery-notice" role="note">
        <strong>Important: Search results are not verified.</strong>
        <p>
          These are live web discovery candidates. Always open the original
          announcement and check its authenticity, eligibility, deadline
          and application status before applying.
        </p>
      </section>

      <form className="live-discovery-form" onSubmit={handleSearch}>
        <label>
          What are you looking for?
          <input
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="e.g. AI internships for students"
            maxLength={300}
            required
          />
        </label>

        <div className="live-discovery-filters">
          <label>
            Opportunity category
            <select
              value={category}
              onChange={event => setCategory(event.target.value)}
            >
              {CATEGORIES.map(item => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label>
            Country
            <input
              type="text"
              value={country}
              onChange={event => setCountry(event.target.value)}
              placeholder="e.g. India"
              maxLength={80}
            />
          </label>

          <label>
            Search provider
            <select
              value={provider}
              onChange={event => setProvider(event.target.value)}
            >
              <option value="both">Exa + Tavily</option>
              <option value="exa">Exa</option>
              <option value="tavily">Tavily</option>
            </select>
          </label>
        </div>

        <button
          type="submit"
          className="live-discovery-search-button"
          disabled={loading || !query.trim()}
        >
          {loading ? 'Searching the web...' : '✧ Discover opportunities'}
        </button>
      </form>

      {error && (
        <div className="live-discovery-error" role="alert">
          {error}
        </div>
      )}

      {loading && (
        <div className="live-discovery-loading" role="status">
          <span className="live-discovery-spinner" />
          <p>Searching live sources. This may take a few moments.</p>
        </div>
      )}

      {searchInfo && !loading && (
        <section className="live-discovery-results">
          <div className="live-discovery-results-heading">
            <div>
              <span className="live-discovery-eyebrow">
                LIVE SEARCH RESULTS
              </span>
              <h3>{searchInfo.count} candidates discovered</h3>
            </div>

            <span className="live-discovery-status">
              DISCOVERED_UNVERIFIED
            </span>
          </div>

          <p className="live-discovery-query">
            Search: {searchInfo.query}
          </p>

          <p className="live-discovery-message">
            {searchInfo.message}
          </p>

          {searchInfo.partial && (
            <div className="live-discovery-partial" role="status">
              Some providers could not return results. Showing the
              results available from the successful provider(s).
            </div>
          )}

          {searchInfo.providerErrors?.length > 0 && (
            <ul className="live-discovery-provider-errors">
              {searchInfo.providerErrors.map(item => (
                <li key={item.provider}>
                  {item.provider}: {item.message}
                </li>
              ))}
            </ul>
          )}

          {results.length === 0 ? (
            <div className="live-discovery-empty">
              <h3>No candidates found</h3>
              <p>Try a broader keyword or another category.</p>
            </div>
          ) : (
            <div className="live-discovery-list">
              {results.map((item, index) => (
                <article
                  className="live-discovery-card"
                  key={item.id || `${item.url}-${index}`}
                >
                  <div className="live-discovery-card-top">
                    <span className="live-discovery-result-number">
                      RESULT {index + 1}
                    </span>

                    <span className="live-discovery-unverified">
                      UNVERIFIED
                    </span>
                  </div>

                  <h3>{item.title}</h3>

                  {item.snippet && (
                    <p className="live-discovery-snippet">
                      {item.snippet}
                    </p>
                  )}

                  <div className="live-discovery-metadata">
                    <span>
                      Source: {item.providers?.join(', ') || item.provider}
                    </span>

                    {item.publishedAt && (
                      <span>
                        Published: {item.publishedAt}
                      </span>
                    )}
                  </div>

                  <a
                    className="live-discovery-source-link"
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open original source ↗
                  </a>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
