# Translation Support - Romanian (i18next)

## Overview
The dispatch app now supports multiple languages using **i18next**, a powerful internationalization framework for React. English and Romanian translations are fully integrated.

## Features

### Language Switching
- **UI Language Selector**: Located in the top-right corner of the app
- **Visual Indicators**: 
  - 🇬🇧 English
  - 🇷🇴 Română (Romanian)
- **Persistent Selection**: User's language choice is saved in browser localStorage

### Supported Languages
1. **English (en)** - Default language
2. **Romanian (ro)** - Full translation

## File Structure

```
src/
├── i18n.js                    # i18next configuration & initialization
├── locales/
│   ├── en.json               # English translation strings
│   └── ro.json               # Romanian translation strings
└── components/
    ├── LanguageSelector.jsx  # Language switcher UI component
    ├── LanguageSelector.css  # Language selector styling
    └── DriverView.jsx        # Updated to use translations
```

## How to Use Translations

### In Components
```javascript
import { useTranslation } from 'react-i18next';

export default function MyComponent() {
  const { t } = useTranslation();

  return (
    <div>
      <h1>{t('common.loading')}</h1>
      <p>{t('driverView.noActiveTrip')}</p>
    </div>
  );
}
```

### Adding New Translations

1. Add the key-value pair to both `src/locales/en.json` and `src/locales/ro.json`:

**en.json:**
```json
{
  "mySection": {
    "myKey": "English text here"
  }
}
```

**ro.json:**
```json
{
  "mySection": {
    "myKey": "Text in Romanian here"
  }
}
```

2. Use in your component:
```javascript
const { t } = useTranslation();
<span>{t('mySection.myKey')}</span>
```

## Translation Namespaces

The translations are organized by functional area:

- **nav**: Navigation labels
- **common**: Common UI elements (buttons, status messages)
- **driverView**: Driver view specific strings
- **fleetWizard**: Fleet management wizard strings
- **ganttBoard**: Schedule board strings
- **alerts**: Alert messages

## Language Persistence

The selected language is automatically saved to `localStorage` with the key `language`. When users return to the app, their language preference is restored.

## Components Translated

### ✅ DriverView.jsx
- Loading states
- Trip status messages
- Detail labels
- Action buttons
- Modal dialogs
- Alert messages

### 📋 To Be Translated
- FleetWizard.jsx
- GanttBoard.jsx
- Other components as needed

## Browser Compatibility

Works in all modern browsers supporting:
- localStorage API
- ES6 modules
- React 18+

## Future Enhancements

1. Add more languages (French, German, Spanish, etc.)
2. Auto-detect browser language preference
3. Add date/time localization (date-fns integration)
4. Namespace-based code splitting for better performance
5. Translation management UI for admins

## Dependencies

- **i18next** (^23.x): Core i18n library
- **react-i18next** (^13.x): React bindings for i18next

## Notes

- The app defaults to English if no language is selected or if an invalid language is requested
- All translation keys are case-sensitive
- Use descriptive, hierarchical key names for better maintainability
- Keep translated text concise, especially for UI buttons and labels
