import React from 'react'

function Header({ heading, description, buttonText, onButtonClick, actions = null }) {
  return (
    <div className="flex items-center justify-between gap-4 flex-wrap mb-6">
      {/* Heading and description */}
      <div className="min-w-0">
        <h1 className="text-3xl font-bold theme-text-primary">{heading}</h1>
        <p className="text-sm theme-text-secondary">{description}</p>
      </div>

      {/* Custom actions (e.g. product select) or legacy button */}
      {actions != null ? (
        <div className="shrink-0">{actions}</div>
      ) : buttonText ? (
        <button
          onClick={onButtonClick}
          className="btn btn-primary"
        >
          {buttonText}
        </button>
      ) : null}
    </div>
  )
}

export default Header
