# Form Components Documentation

This document outlines the enhanced form components available for consistent styling across the application.

## Available Components

### FormInput
A versatile input component with built-in validation, icons, and password toggle functionality.

```jsx
import { FormInput } from '../components/Common';

<FormInput
  label="Username"
  name="username"
  type="text"
  placeholder="Enter your username"
  value={value}
  onChange={handleChange}
  error={errors.username}
  required
  icon={User}
  size="md" // sm, md, lg
/>

// Password input with toggle
<FormInput
  label="Password"
  name="password"
  placeholder="Enter your password"
  value={password}
  onChange={handleChange}
  showPasswordToggle
  showPassword={showPassword}
  onTogglePassword={() => setShowPassword(!showPassword)}
  icon={Lock}
/>
```

### FormSelect
Dropdown component with consistent styling and dark theme support.

```jsx
import { FormSelect } from '../components/Common';

const options = [
  { value: 'option1', label: 'Option 1' },
  { value: 'option2', label: 'Option 2' },
];

<FormSelect
  label="Select an option"
  name="selection"
  options={options}
  value={selectedValue}
  onChange={handleChange}
  placeholder="Choose..."
  required
  error={errors.selection}
/>
```

### FormTextarea
Textarea component with character counting and resize options.

```jsx
import { FormTextarea } from '../components/Common';

<FormTextarea
  label="Description"
  name="description"
  placeholder="Enter description..."
  value={description}
  onChange={handleChange}
  rows={4}
  maxLength={500}
  resize="vertical" // none, vertical, horizontal, both
  error={errors.description}
/>
```

### SearchInput
Specialized search input with clear functionality.

```jsx
import { SearchInput } from '../components/Common';

<SearchInput
  placeholder="Search users..."
  value={searchTerm}
  onChange={(e) => setSearchTerm(e.target.value)}
  onClear={() => setSearchTerm('')}
  size="md"
  showClearButton={true}
/>
```

## Global CSS Classes

For quick styling of existing inputs without component replacement:

```jsx
// Basic input
<input className="form-input" />

// Small input
<input className="form-input form-input-sm" />

// Large input
<input className="form-input form-input-lg" />

// Error state
<input className="form-input form-input-error" />

// Select dropdown
<select className="form-select">
  <option>Option 1</option>
</select>

// Textarea
<textarea className="form-textarea" rows={4} />

// Search input
<input className="form-search" />

// Labels
<label className="form-label">Field Name</label>

// Buttons
<button className="btn-primary">Primary Action</button>
<button className="btn-secondary">Secondary Action</button>

// Checkboxes and radios
<input type="checkbox" className="form-checkbox" />
<input type="radio" className="form-radio" />
```

## Design Standards

### Sizing
- **Small (sm)**: 36px min-height, ideal for compact forms
- **Medium (md)**: 44px min-height, default size for most forms
- **Large (lg)**: 52px min-height, for prominent inputs

### Spacing
- Labels have 12px (mb-3) bottom margin
- Form sections have 24px (space-y-6) vertical spacing
- Button groups have 16px (space-x-4) horizontal spacing

### Colors
- **Borders**: Gray-300 (light) / Gray-600 (dark)
- **Focus**: Blue-500 (light) / Blue-400 (dark)
- **Error**: Red-500 (light) / Red-400 (dark)
- **Text**: Gray-900 (light) / White (dark)

### Dark Theme
All components automatically adapt to dark theme using Tailwind's `dark:` variants.

## Best Practices

1. **Use consistent sizing**: Stick to md (44px) for most forms
2. **Provide clear labels**: Always include descriptive labels
3. **Handle validation**: Show errors with appropriate styling
4. **Maintain accessibility**: Include proper ARIA attributes
5. **Group related fields**: Use proper spacing and sections
6. **Test both themes**: Ensure components work in light and dark modes

## Migration Guide

To update existing forms:

1. Replace basic inputs with FormInput components
2. Update selects to use FormSelect
3. Convert textareas to FormTextarea
4. Apply global CSS classes where component replacement isn't feasible
5. Ensure consistent button sizing with btn-primary/btn-secondary classes

This system ensures consistent, accessible, and well-styled forms across the entire application. 