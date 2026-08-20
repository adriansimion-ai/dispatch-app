# Romanian Translation - Quick Start Guide

## 🌍 Language Switching

The app now supports **English** and **Romanian**. Users can switch languages at any time using the language selector in the top-right corner of the header.

### Visual Indicators
- **🇬🇧 EN** = English
- **🇷🇴 RO** = Română (Romanian)

### How to Switch
1. Click the flag icon in the top-right corner
2. Select your preferred language
3. The entire app will immediately translate
4. Your choice is saved automatically (persists on next visit)

---

## 📝 Translated Components

### ✅ Fully Translated
- **DriverView**: Trip details, actions, alerts, status messages
- **FleetWizard**: Vehicle management workflow
- **LanguageSelector**: Language switcher UI
- **Common UI**: Buttons, labels, and error messages

### 📋 Translation Keys by Section

#### Navigation & Common
```
nav.driverView
nav.fleetManagement
nav.schedule
nav.language
common.loading
common.save
common.cancel
common.error
```

#### Driver View
```
driverView.title
driverView.noActiveTrip
driverView.passenger
driverView.pickupTime
driverView.destination
driverView.status
driverView.completeTrip
driverView.reportIssue
driverView.sendAlert
```

#### Fleet Wizard
```
fleetWizard.title
fleetWizard.selectType
fleetWizard.sedanLabel
fleetWizard.fleetId
fleetWizard.licensePlate
fleetWizard.seatingCapacity
fleetWizard.bagCapacity
```

---

## 🔧 Adding New Translations

### Step 1: Add English Translation
Edit `src/locales/en.json`:
```json
{
  "myFeature": {
    "myLabel": "English text"
  }
}
```

### Step 2: Add Romanian Translation
Edit `src/locales/ro.json`:
```json
{
  "myFeature": {
    "myLabel": "Text în limba română"
  }
}
```

### Step 3: Use in Component
```javascript
import { useTranslation } from 'react-i18next';

export default function MyComponent() {
  const { t } = useTranslation();
  
  return <h1>{t('myFeature.myLabel')}</h1>;
}
```

---

## 🎯 Best Practices

1. **Use Hierarchical Keys**: Group related strings
   - ✅ `driverView.completeTrip`
   - ❌ `complete_trip`

2. **Keep Translations Concise**: UI text should be brief
   - ✅ "Complete Trip"
   - ❌ "Please click here to mark this trip as completed"

3. **Maintain Consistency**: 
   - Keep terminology consistent across both languages
   - Test UI layout with longer Romanian text (if applicable)

4. **Browser DevTools**: 
   - Open Console → Check `i18n.language` to verify current language
   - All translation keys use dot notation

---

## 🚀 Future Enhancements

- [ ] Date/time localization via `date-fns`
- [ ] Add more languages (French, German, Spanish)
- [ ] Admin translation management UI
- [ ] Auto-detect browser language
- [ ] Translation namespace splitting for performance

---

## 📚 File Structure

```
frontend/
├── src/
│   ├── i18n.js                      # i18next config
│   ├── locales/
│   │   ├── en.json                  # English translations
│   │   └── ro.json                  # Romanian translations
│   ├── components/
│   │   ├── LanguageSelector.jsx     # Language switcher
│   │   ├── LanguageSelector.css
│   │   └── DriverView.jsx           # Uses translations
│   ├── main.jsx                     # Imports i18n
│   └── App.jsx                      # Includes LanguageSelector
```

---

## 🧪 Testing

### Test English
1. Open the app (defaults to English)
2. Verify all text displays correctly
3. Click language selector to switch away and back

### Test Romanian
1. Click 🇷🇴 RO button
2. All text should switch to Romanian
3. Refresh page - language should persist
4. Check localStorage: `localStorage.getItem('language')` → `"ro"`

### Verify No Errors
- Open DevTools Console
- No translation missing errors should appear
- Check Network tab - all locales loaded correctly

---

## ⚡ Performance Notes

- Translations are loaded synchronously at startup
- Language switching is instant (no page reload needed)
- localStorage caching prevents redundant loads
- File size impact: ~5KB for both language files (gzipped)

---

## 📞 Support

For questions about:
- **Translation keys**: Check `src/locales/en.json`
- **i18next setup**: See `src/i18n.js`
- **Component integration**: Look for `useTranslation()` hook examples

Need to add a new language? Follow the same pattern:
1. Create `src/locales/es.json` for Spanish
2. Add to i18n.js resources
3. Update LanguageSelector.jsx with new language option
