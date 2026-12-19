
import React from 'react';
import './sidebar.css';

const navigation = [
  { icon: '✧', label: 'Discover Opportunities' },
  { icon: '＋', label: 'Submit Opportunity' },
  { icon: '♡', label: 'Saved Opportunities' },
  { icon: '▤', label: 'Application Tracker' },
  { icon: '▦', label: 'Calendar' },
  { icon: '▣', label: 'My Work' },
];

export default function Sidebar({
  activePage,
  onNavigate,
  showAdminReview,
}) {
  const visibleNavigation = showAdminReview
    ? [
        ...navigation,
        { icon: '🛡️', label: 'Admin Review' },
        { icon: '⚙️', label: 'Source Management' },
      ]
    : navigation;
  return (
    <aside className='sidebar'>
      <div className='sidebar-brand'>
        <img
          src={`${process.env.PUBLIC_URL}/pink-in-tech-logo.png`}
          alt='Pink in Tech'
          className='sidebar-logo'
        />
      </div>

      <p className='nav-heading'>YOUR WORKSPACE</p>

      <nav className='sidebar-navigation'>
        {visibleNavigation.map((item) => (
          <button
            type='button'
            key={item.label}
            className={`nav-item ${
              activePage === item.label ? 'active' : ''
            }`}
            onClick={() => onNavigate?.(item.label)}
          >
            <span className='nav-icon'>{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className='sidebar-bottom'>
        <div className='sidebar-help'>? &nbsp; Help & Support</div>
        <div className='sidebar-profile'>
          <div className='profile-avatar'>P</div>
          <div>
            <strong>Pink in Tech Member</strong>
            <span>Opportunity Explorer</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
