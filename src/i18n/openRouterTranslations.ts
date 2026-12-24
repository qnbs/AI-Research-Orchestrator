/** Everything around OpenRouter in Settings (ADR 0010). */
export const openRouterTranslations = {
  en: {
    'openrouter.paused': 'OpenRouter is paused until {time} after repeated limits.',
    'openrouter.resume': 'End pause',
    'openrouter.choose': 'Choose a model',
    'openrouter.catalog.loading': 'Loading the current models from OpenRouter…',
    'openrouter.catalog.loaded': '{count} text models, {free} of them free. As of {date}.',
    'openrouter.catalog.failed':
      'The model list from OpenRouter could not be loaded. The built-in suggestions are shown.',
    'openrouter.catalog.unchecked':
      'OpenRouter did not say which models your account may use. Check your key; the list shows all models.',
    'openrouter.missing':
      '{model} is no longer in the model list of OpenRouter. Nothing was changed. Choose another model:',
    'openrouter.blocked':
      'The settings of your OpenRouter account do not allow {model}. Change them at OpenRouter or choose another model:',
    'openrouter.noJson':
      '{model} does not offer JSON output. Searches and ranking need it, so a run would fail. Choose another model:',
    'openrouter.randomModel':
      'openrouter/free picks a free model at random for every request. One report can come from several models.',
    'openrouter.picker.title': 'OpenRouter models',
    'openrouter.picker.search': 'Search by name',
    'openrouter.picker.free': 'Free only',
    'openrouter.picker.json': 'With JSON output only',
    'openrouter.picker.context': 'Context length',
    'openrouter.picker.contextAny': 'Any',
    'openrouter.picker.contextMin': 'at least {count} tokens',
    'openrouter.picker.price': 'Price per 1M output tokens',
    'openrouter.picker.priceAny': 'Any',
    'openrouter.picker.priceMax': 'up to ${price}',
    'openrouter.picker.results': '{count} models',
    'openrouter.picker.more':
      'The first {shown} of {count} models. Narrow the search to see others.',
    'openrouter.picker.none': 'No model matches. Remove a filter.',
    'openrouter.model.free': 'Free',
    'openrouter.model.random': 'Free, random model',
    'openrouter.model.price': '${input} / ${output} per 1M',
    'openrouter.model.priceUnknown': 'Price varies',
    'openrouter.model.context': '{count} tokens context',
    'openrouter.model.noJson': 'No JSON',
    'openrouter.model.blocked': 'Not allowed by your account',
    'openrouter.model.expires': 'Ends on {date}',
    'openrouter.model.selected': 'Selected',
  },
  de: {
    'openrouter.paused': 'OpenRouter pausiert nach wiederholten Limits bis {time}.',
    'openrouter.resume': 'Pause beenden',
    'openrouter.choose': 'Modell auswählen',
    'openrouter.catalog.loading': 'Aktuelle Modelle von OpenRouter werden geladen …',
    'openrouter.catalog.loaded': '{count} Textmodelle, davon {free} kostenlos. Stand: {date}.',
    'openrouter.catalog.failed':
      'Die Modellliste von OpenRouter konnte nicht geladen werden. Angezeigt werden die festen Vorschläge.',
    'openrouter.catalog.unchecked':
      'OpenRouter hat nicht mitgeteilt, welche Modelle Ihr Konto nutzen darf. Prüfen Sie Ihren Schlüssel; die Liste zeigt alle Modelle.',
    'openrouter.missing':
      '{model} steht nicht mehr in der Modellliste von OpenRouter. Es wurde nichts geändert. Wählen Sie ein anderes Modell:',
    'openrouter.blocked':
      'Die Einstellungen Ihres OpenRouter-Kontos lassen {model} nicht zu. Ändern Sie sie bei OpenRouter oder wählen Sie ein anderes Modell:',
    'openrouter.noJson':
      '{model} bietet keine JSON-Ausgabe. Suchanfragen und Bewertung brauchen sie, ein Lauf würde scheitern. Wählen Sie ein anderes Modell:',
    'openrouter.randomModel':
      'openrouter/free wählt für jede Anfrage zufällig ein kostenloses Modell. Ein Bericht kann dann von mehreren Modellen stammen.',
    'openrouter.picker.title': 'Modelle bei OpenRouter',
    'openrouter.picker.search': 'Nach Namen suchen',
    'openrouter.picker.free': 'Nur kostenlose',
    'openrouter.picker.json': 'Nur mit JSON-Ausgabe',
    'openrouter.picker.context': 'Kontextlänge',
    'openrouter.picker.contextAny': 'Beliebig',
    'openrouter.picker.contextMin': 'mindestens {count} Token',
    'openrouter.picker.price': 'Preis je 1 Mio. Output-Token',
    'openrouter.picker.priceAny': 'Beliebig',
    'openrouter.picker.priceMax': 'bis ${price}',
    'openrouter.picker.results': '{count} Modelle',
    'openrouter.picker.more':
      'Die ersten {shown} von {count} Modellen. Grenzen Sie die Suche ein, um weitere zu sehen.',
    'openrouter.picker.none': 'Kein Modell passt. Entfernen Sie einen Filter.',
    'openrouter.model.free': 'Kostenlos',
    'openrouter.model.random': 'Kostenlos, zufälliges Modell',
    'openrouter.model.price': '${input} / ${output} je 1 Mio.',
    'openrouter.model.priceUnknown': 'Preis variiert',
    'openrouter.model.context': '{count} Token Kontext',
    'openrouter.model.noJson': 'Kein JSON',
    'openrouter.model.blocked': 'Von Ihrem Konto nicht zugelassen',
    'openrouter.model.expires': 'Endet am {date}',
    'openrouter.model.selected': 'Ausgewählt',
  },
} as const;
