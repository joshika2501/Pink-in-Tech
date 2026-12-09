
import React, { useState } from 'react';
import WelcomePage from './pages/WelcomePage';
import DashboardPage from './pages/DashboardPage';

export default function App() {
  const [page, setPage] = useState('welcome');

  return (
    <>
      {page === 'welcome' ? (
        <WelcomePage
          onContinue={() => setPage('dashboard')}
        />
      ) : (
        <DashboardPage
          onSignOut={() => setPage('welcome')}
        />
      )}
    </>
  );
}
