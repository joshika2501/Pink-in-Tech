
import React, { useState } from 'react';
import { view } from '@forge/bridge';
import './WelcomePage.css';

const words = ['Discover.', 'Build.', 'Lead.', 'Grow.'];

export default function WelcomePage({ onContinue }) {
  const [stage, setStage] = useState('welcome');
  const [wordIndex, setWordIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (stage !== 'welcome') return undefined;

    const interval = window.setInterval(() => {
      setWordIndex((current) => (current + 1) % words.length);
    }, 2400);

    return () => window.clearInterval(interval);
  }, [stage]);

  const handleAuthentication = async () => {
    setLoading(true);
    setError('');

    try {
      // Forge supplies the authenticated Atlassian app context.
      const context = await view.getContext();

      if (!context) {
        throw new Error('Unable to access your Atlassian app context.');
      }

      onContinue();
    } catch (err) {
      console.error('Pink in Tech access check failed:', err);
      setError(
        'We could not verify your Atlassian session. Please refresh the Jira page and try again.'
      );
      setLoading(false);
    }
  };

  return (
    <main className="bloom-page">
      <div className="bloom-orb bloom-orb-one" />
      <div className="bloom-orb bloom-orb-two" />
      <div className="bloom-orb bloom-orb-three" />

      <div className="bloom-shell">
        <header className="bloom-header">
          <img
            src="./pink-in-tech-logo.png"
            alt="Pink in Tech"
            className="bloom-header-logo"
          />
          <span className="bloom-header-tag">OPPORTUNITY INTELLIGENCE</span>
        </header>

        {stage === 'welcome' && (
          <section className="bloom-hero">
            <img
              src="./pink-in-tech-logo.png"
              alt=""
              aria-hidden="true"
              className="bloom-watermark"
            />

            <div className="bloom-copy">
              <p className="bloom-eyebrow">
                YOUR SPACE. YOUR OPPORTUNITIES.
              </p>

              <h1 className="bloom-title">
                Make your next move
                <span> in technology.</span>
              </h1>

              <p className="bloom-description">
                A space to discover internships, hackathons, research,
                scholarships and conferences designed to help you grow.
              </p>

              <div className="bloom-changing-line" aria-live="polite">
                <span className="bloom-changing-word" key={wordIndex}>
                  {words[wordIndex]}
                </span>
                <span className="bloom-changing-caption">
                  Your next opportunity starts here.
                </span>
              </div>

              <button
                className="bloom-primary-button"
                onClick={() => setStage('login')}
              >
                Enter your space
                <span aria-hidden="true">→</span>
              </button>

              <p className="bloom-motto">
                OF THE WOMEN, FOR THE WOMEN, AND BY THE WOMEN.
              </p>
            </div>

            <div className="bloom-floating-card bloom-card-one">
              <span className="bloom-card-icon">✧</span>
              <div>
                <strong>Internships</strong>
                <small>Explore new career paths</small>
              </div>
            </div>

            <div className="bloom-floating-card bloom-card-two">
              <span className="bloom-card-icon">⚑</span>
              <div>
                <strong>Hackathons</strong>
                <small>Turn ideas into impact</small>
              </div>
            </div>

            <div className="bloom-floating-card bloom-card-three">
              <span className="bloom-card-icon">◎</span>
              <div>
                <strong>Research & more</strong>
                <small>Find room to grow</small>
              </div>
            </div>
          </section>
        )}

        {stage === 'login' && (
          <section className="bloom-login">
            <div className="bloom-login-art">
              <img
                src="./pink-in-tech-logo.png"
                alt="Pink in Tech"
                className="bloom-login-watermark"
              />
              <p className="bloom-eyebrow">YOUR JOURNEY STARTS HERE</p>
              <h1>
                A world of
                <span> possibilities.</span>
              </h1>
              <p>
                Your opportunities, your progress, your space.
                Everything starts with a secure sign-in.
              </p>
              <div className="bloom-login-pills">
                <span>Discover</span>
                <span>Connect</span>
                <span>Grow</span>
              </div>
            </div>

            <div className="bloom-login-panel">
              <div className="bloom-login-icon">P</div>
              <p className="bloom-eyebrow">WELCOME TO PINK IN TECH</p>
              <h2>Welcome back!</h2>
              <p className="bloom-login-description">
                Continue with your Atlassian account to access your
                opportunity workspace.
              </p>

              <div className="bloom-security-note">
                <span>♧</span>
                <div>
                  <strong>Secure Atlassian access</strong>
                  <small>
                    Your sign-in is managed by Atlassian. Pink in Tech
                    does not collect your password.
                  </small>
                </div>
              </div>

              {error && (
                <div className="bloom-error" role="alert">
                  {error}
                </div>
              )}

              <button
                className="bloom-primary-button bloom-login-button"
                onClick={handleAuthentication}
                disabled={loading}
              >
                {loading ? 'Checking your session...' : 'Continue with Atlassian'}
                {!loading && <span aria-hidden="true">→</span>}
              </button>

              <button
                className="bloom-back-button"
                onClick={() => {
                  setError('');
                  setStage('welcome');
                }}
                disabled={loading}
              >
                ← Back to welcome
              </button>

              <p className="bloom-privacy">
                <span>⌑</span> Protected through your Atlassian session
              </p>
            </div>
          </section>
        )}

        <footer className="bloom-footer">
          <span>Pink in Tech</span>
          <span>Discover. Apply. Achieve.</span>
          <span>Made for women in technology ♡</span>
        </footer>
      </div>
    </main>
  );
}
