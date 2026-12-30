/** Everything around OpenRouter in Settings (ADR 0010). */
export const openRouterTranslations = {
  en: {
    'openrouter.paused': 'OpenRouter is paused until {time} after repeated limits.',
    'openrouter.resume': 'End pause',
    'openrouter.choose': 'Choose a model',
    'openrouter.openSettings': 'Open settings to choose a model or change the rules',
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
    'openrouter.nowPaid':
      '{model} cost nothing when you chose it. It has a price now, so its requests are refused. Choose a free model, or accept the price by choosing it again in the list:',
    'openrouter.noLongerFree':
      '{model} cost nothing when you chose it. OpenRouter names no price for it any more, so its requests still go out only free of charge and may be refused. Choose a free model, or allow costs by choosing it again in the list:',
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
    'openrouter.signIn': 'Sign in with OpenRouter',
    'openrouter.signIn.hint':
      'Opens OpenRouter. There you confirm a key for this app and can set a spending limit. You can also enter a key yourself.',
    'openrouter.signIn.saved': 'Signed in with OpenRouter. The key is stored encrypted.',
    'openrouter.signIn.cancelled':
      'The sign-in with OpenRouter was cancelled. Nothing was changed.',
    'openrouter.signIn.mismatch':
      'This sign-in does not belong to this window or has expired. Nothing was stored. Please start it again here.',
    'openrouter.signIn.failed':
      'The sign-in with OpenRouter did not work. Please try again or enter a key.',
    'openrouter.switch.hint':
      'You use OpenRouter through the OpenAI setting. The new OpenRouter provider adds the model list, privacy rules, cost limit and clearer errors. The model stays the same, and a stored OpenRouter key moves to its own place.',
    'openrouter.switch.failed':
      'The key could not be moved, so nothing was changed. Try again, or save the key under OpenRouter yourself.',
    'openrouter.switch.otherKey':
      'There was already another key under OpenRouter, and it is used now. The key under OpenAI stays there until you remove it. It is never sent to OpenAI.',
    'openrouter.switch': 'Switch to OpenRouter',
    'openrouter.privacy': 'Privacy and costs',
    'openrouter.collection': 'Also allow providers that collect prompts',
    'openrouter.collection.off':
      'Off: requests go only to providers that do not collect your prompts. If a model has none, the request fails instead of being sent elsewhere.',
    'openrouter.collection.on':
      'On: providers may store your topics and texts and use them for training.',
    'openrouter.collection.confirmTitle': 'Allow collection of your prompts?',
    'openrouter.collection.confirm':
      'More models become available. In return, the provider that answers may store your research topics, the article texts sent along and your chat questions, and use them to train models. You can switch this off again, but data already collected stays with the provider.',
    'openrouter.collection.allow': 'Allow collection',
    'openrouter.zdr': 'Only providers without storage',
    'openrouter.zdr.hint':
      'Uses only providers with zero data retention. Some may still keep requests for safety checks; this can be excluded in your OpenRouter account. Fewer models are available.',
    'openrouter.limit': 'Cost limit per run (USD)',
    'openrouter.limit.none': 'No limit',
    'openrouter.limit.hint':
      'Checked before each step with estimated tokens. If the next step would cost too much, the run stops. For models with a varying price, only the money already spent counts.',
    'openrouter.limit.priceUnknown':
      'The price of this model is unknown right now. Your cost limit can only compare what has already been spent, so a single step may exceed it.',
    'openrouter.limit.invalid': 'Enter an amount such as 0.50 or leave the field empty.',
    'openrouter.account.check': 'Test connection and show limits',
    'openrouter.account.ok': 'The key works.',
    'openrouter.account.noKey': 'Save an OpenRouter key first.',
    'openrouter.account.free': 'Free models: {remaining} of {limit} requests left today.',
    'openrouter.account.left': 'Limit of this key: {amount} left.',
    'openrouter.account.noLimit': 'This key has no spending limit of its own.',
    'openrouter.account.used': 'Spent with this key so far: {amount}.',
    'report.origin.answered': 'Written with {provider}. Answered by: {model}.',
    'report.origin.requested': 'Written with {provider}. Requested model: {model}.',
    'report.origin.provider': 'Written with {provider}.',
    'report.origin.noCollection': 'Privacy: only providers that do not collect prompts.',
    'report.origin.collection': 'Privacy: providers were allowed to collect prompts.',
    'report.origin.zdr': 'Only providers without storage.',
    'report.origin.cost': 'Cost reported by the provider: ${amount}.',
    'openrouter.spentWithoutReport':
      'The run stopped before a report was ready. Cost reported so far: ${amount} ({models}).',
  },
  de: {
    'openrouter.paused': 'OpenRouter pausiert nach wiederholten Limits bis {time}.',
    'openrouter.resume': 'Pause beenden',
    'openrouter.choose': 'Modell auswählen',
    'openrouter.openSettings': 'Einstellungen öffnen: Modell wählen oder Regeln ändern',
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
    'openrouter.nowPaid':
      '{model} war kostenlos, als Sie es gewählt haben. Jetzt hat es einen Preis, deshalb werden Anfragen abgelehnt. Wählen Sie ein kostenloses Modell, oder nehmen Sie den Preis an, indem Sie dieses Modell in der Liste erneut wählen:',
    'openrouter.noLongerFree':
      '{model} war kostenlos, als Sie es gewählt haben. OpenRouter nennt jetzt keinen Preis mehr. Anfragen gehen weiter nur kostenlos hinaus und können abgelehnt werden. Wählen Sie ein kostenloses Modell, oder erlauben Sie Kosten, indem Sie dieses Modell in der Liste erneut wählen:',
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
    'openrouter.signIn': 'Mit OpenRouter anmelden',
    'openrouter.signIn.hint':
      'Öffnet OpenRouter. Dort bestätigen Sie einen Schlüssel für diese App und können ein Ausgabenlimit setzen. Sie können auch selbst einen Schlüssel eingeben.',
    'openrouter.signIn.saved':
      'Mit OpenRouter angemeldet. Der Schlüssel ist verschlüsselt gespeichert.',
    'openrouter.signIn.cancelled':
      'Die Anmeldung bei OpenRouter wurde abgebrochen. Es wurde nichts geändert.',
    'openrouter.signIn.mismatch':
      'Diese Anmeldung gehört nicht zu diesem Fenster oder ist abgelaufen. Es wurde nichts gespeichert. Bitte starten Sie sie hier neu.',
    'openrouter.signIn.failed':
      'Die Anmeldung bei OpenRouter hat nicht geklappt. Bitte versuchen Sie es erneut oder geben Sie einen Schlüssel ein.',
    'openrouter.switch.hint':
      'Sie nutzen OpenRouter über die Einstellung für OpenAI. Der neue Anbieter OpenRouter bringt Modellliste, Datenschutzregeln, Kostenlimit und klarere Fehlermeldungen. Das Modell bleibt gleich, ein gespeicherter OpenRouter-Schlüssel zieht an seinen eigenen Platz um.',
    'openrouter.switch.failed':
      'Der Schlüssel konnte nicht verschoben werden, deshalb wurde nichts geändert. Versuchen Sie es erneut oder speichern Sie den Schlüssel selbst unter OpenRouter.',
    'openrouter.switch.otherKey':
      'Unter OpenRouter lag schon ein anderer Schlüssel, er wird jetzt benutzt. Der Schlüssel unter OpenAI bleibt dort, bis Sie ihn entfernen. Er wird nie an OpenAI gesendet.',
    'openrouter.switch': 'Zu OpenRouter wechseln',
    'openrouter.privacy': 'Datenschutz und Kosten',
    'openrouter.collection': 'Auch Anbieter zulassen, die Eingaben sammeln',
    'openrouter.collection.off':
      'Aus: Anfragen gehen nur an Anbieter, die Ihre Eingaben nicht sammeln. Hat ein Modell keinen solchen Anbieter, schlägt die Anfrage fehl und geht an niemanden sonst.',
    'openrouter.collection.on':
      'An: Anbieter dürfen Ihre Themen und Texte speichern und für Training verwenden.',
    'openrouter.collection.confirmTitle': 'Sammeln Ihrer Eingaben erlauben?',
    'openrouter.collection.confirm':
      'Damit stehen mehr Modelle bereit. Dafür darf der antwortende Anbieter Ihre Recherchethemen, die mitgesendeten Artikeltexte und Ihre Chatfragen speichern und zum Training von Modellen verwenden. Sie können das wieder ausschalten, bereits gesammelte Daten bleiben aber beim Anbieter.',
    'openrouter.collection.allow': 'Sammeln erlauben',
    'openrouter.zdr': 'Nur Anbieter ohne Speicherung',
    'openrouter.zdr.hint':
      'Nutzt nur Anbieter, die nichts speichern (Zero Data Retention). Einige dürfen Anfragen trotzdem für Sicherheitsprüfungen aufbewahren; das lässt sich in Ihrem OpenRouter-Konto ausschließen. Es stehen weniger Modelle bereit.',
    'openrouter.limit': 'Kostenlimit pro Lauf (USD)',
    'openrouter.limit.none': 'Kein Limit',
    'openrouter.limit.hint':
      'Wird vor jedem Schritt mit geschätzten Token geprüft. Wäre der nächste Schritt zu teuer, endet der Lauf. Bei Modellen mit wechselndem Preis zählt nur, was schon ausgegeben wurde.',
    'openrouter.limit.priceUnknown':
      'Der Preis dieses Modells ist gerade nicht bekannt. Ihr Kostenlimit kann nur vergleichen, was schon ausgegeben wurde; ein einzelner Schritt kann es also überschreiten.',
    'openrouter.limit.invalid':
      'Geben Sie einen Betrag wie 0,50 ein oder lassen Sie das Feld leer.',
    'openrouter.account.check': 'Verbindung testen und Limits anzeigen',
    'openrouter.account.ok': 'Der Schlüssel funktioniert.',
    'openrouter.account.noKey': 'Speichern Sie zuerst einen OpenRouter-Schlüssel.',
    'openrouter.account.free':
      'Kostenlose Modelle: heute noch {remaining} von {limit} Anfragen übrig.',
    'openrouter.account.left': 'Limit dieses Schlüssels: noch {amount}.',
    'openrouter.account.noLimit': 'Dieser Schlüssel hat kein eigenes Ausgabenlimit.',
    'openrouter.account.used': 'Bisher mit diesem Schlüssel ausgegeben: {amount}.',
    'report.origin.answered': 'Erstellt mit {provider}. Geantwortet hat: {model}.',
    'report.origin.requested': 'Erstellt mit {provider}. Angefragtes Modell: {model}.',
    'report.origin.provider': 'Erstellt mit {provider}.',
    'report.origin.noCollection': 'Datenschutz: nur Anbieter, die Eingaben nicht sammeln.',
    'report.origin.collection': 'Datenschutz: Anbieter durften Eingaben sammeln.',
    'report.origin.zdr': 'Nur Anbieter ohne Speicherung.',
    'report.origin.cost': 'Vom Anbieter gemeldete Kosten: ${amount}.',
    'openrouter.spentWithoutReport':
      'Der Lauf wurde beendet, bevor ein Bericht vorlag. Bisher gemeldete Kosten: ${amount} ({models}).',
  },
} as const;
