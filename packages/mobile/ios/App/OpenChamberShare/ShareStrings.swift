import Foundation

/// What the share extension says, in the phone's language. The extension shows at most a
/// notification or a one-button alert, so its few lines live here instead of a strings
/// table per language in the Xcode project.
struct ShareStrings {
    /// Notification body when the share opened a draft.
    let openDraft: String
    /// Notification body when every item was refused; the app names them.
    let nothingTaken: String
    /// Alert shown when notifications are off.
    let savedTitle: String
    let savedMessage: String
    /// Alert shown when notifications are off and nothing could be attached; the app
    /// names each refused item once it is opened.
    let failedTitle: String
    let failedMessage: String
    let ok: String

    static func forPreferredLanguages(_ preferences: [String] = Locale.preferredLanguages) -> ShareStrings {
        let language = Bundle.preferredLocalizations(from: Array(table.keys), forPreferences: preferences).first
        return language.flatMap { table[$0] } ?? table["en"]!
    }

    static let table: [String: ShareStrings] = [
        "en": .init(
            openDraft: "Tap to open the draft in Reveal",
            nothingTaken: "Reveal couldn't attach this. Tap to see why",
            savedTitle: "Saved to Reveal",
            savedMessage: "Open Reveal to continue in a new draft.",
            failedTitle: "Couldn't attach to Reveal",
            failedMessage: "Open Reveal to see why.",
            ok: "OK"),
        "ar": .init(
            openDraft: "اضغط لفتح المسودة في Reveal",
            nothingTaken: "تعذّر على Reveal إرفاق هذا. اضغط لمعرفة السبب",
            savedTitle: "تم الحفظ في Reveal",
            savedMessage: "افتح Reveal للمتابعة في مسودة جديدة.",
            failedTitle: "تعذّر الإرفاق في Reveal",
            failedMessage: "افتح Reveal لمعرفة السبب.",
            ok: "حسنًا"),
        "de": .init(
            openDraft: "Tippen, um den Entwurf in Reveal zu öffnen",
            nothingTaken: "Reveal konnte das nicht anhängen. Tippen für Details",
            savedTitle: "In Reveal gespeichert",
            savedMessage: "Öffne Reveal, um in einem neuen Entwurf weiterzumachen.",
            failedTitle: "Anhängen in Reveal fehlgeschlagen",
            failedMessage: "Öffne Reveal, um den Grund zu sehen.",
            ok: "OK"),
        "es": .init(
            openDraft: "Toca para abrir el borrador en Reveal",
            nothingTaken: "Reveal no pudo adjuntar esto. Toca para ver el motivo",
            savedTitle: "Guardado en Reveal",
            savedMessage: "Abre Reveal para continuar en un borrador nuevo.",
            failedTitle: "No se pudo adjuntar en Reveal",
            failedMessage: "Abre Reveal para ver el motivo.",
            ok: "OK"),
        "fr": .init(
            openDraft: "Touchez pour ouvrir le brouillon dans Reveal",
            nothingTaken: "Reveal n'a pas pu joindre ceci. Touchez pour voir pourquoi",
            savedTitle: "Enregistré dans Reveal",
            savedMessage: "Ouvrez Reveal pour continuer dans un nouveau brouillon.",
            failedTitle: "Impossible de joindre dans Reveal",
            failedMessage: "Ouvrez Reveal pour voir pourquoi.",
            ok: "OK"),
        "he": .init(
            openDraft: "הקש כדי לפתוח את הטיוטה ב-Reveal",
            nothingTaken: "Reveal לא הצליח לצרף את זה. הקש כדי לראות למה",
            savedTitle: "נשמר ב-Reveal",
            savedMessage: "פתח את Reveal כדי להמשיך בטיוטה חדשה.",
            failedTitle: "לא ניתן לצרף ב-Reveal",
            failedMessage: "פתח את Reveal כדי לראות למה.",
            ok: "אישור"),
        "ja": .init(
            openDraft: "タップしてRevealで下書きを開く",
            nothingTaken: "Revealに添付できませんでした。タップして理由を確認",
            savedTitle: "Revealに保存しました",
            savedMessage: "Revealを開くと新しい下書きで続けられます。",
            failedTitle: "Revealに添付できませんでした",
            failedMessage: "Revealを開いて理由を確認してください。",
            ok: "OK"),
        "ko": .init(
            openDraft: "탭하여 Reveal에서 초안 열기",
            nothingTaken: "Reveal에 첨부하지 못했습니다. 탭하여 이유 보기",
            savedTitle: "Reveal에 저장됨",
            savedMessage: "Reveal을 열어 새 초안에서 계속하세요.",
            failedTitle: "Reveal에 첨부하지 못했습니다",
            failedMessage: "Reveal을 열어 이유를 확인하세요.",
            ok: "확인"),
        "nl": .init(
            openDraft: "Tik om het concept in Reveal te openen",
            nothingTaken: "Reveal kon dit niet bijvoegen. Tik om te zien waarom",
            savedTitle: "Bewaard in Reveal",
            savedMessage: "Open Reveal om verder te gaan in een nieuw concept.",
            failedTitle: "Bijvoegen in Reveal mislukt",
            failedMessage: "Open Reveal om te zien waarom.",
            ok: "OK"),
        "pl": .init(
            openDraft: "Stuknij, aby otworzyć szkic w Reveal",
            nothingTaken: "Reveal nie mógł tego dołączyć. Stuknij, aby zobaczyć dlaczego",
            savedTitle: "Zapisano w Reveal",
            savedMessage: "Otwórz Reveal, aby kontynuować w nowym szkicu.",
            failedTitle: "Nie udało się dołączyć w Reveal",
            failedMessage: "Otwórz Reveal, aby zobaczyć dlaczego.",
            ok: "OK"),
        "pt-BR": .init(
            openDraft: "Toque para abrir o rascunho no Reveal",
            nothingTaken: "O Reveal não conseguiu anexar isto. Toque para ver o motivo",
            savedTitle: "Salvo no Reveal",
            savedMessage: "Abra o Reveal para continuar em um novo rascunho.",
            failedTitle: "Não foi possível anexar no Reveal",
            failedMessage: "Abra o Reveal para ver o motivo.",
            ok: "OK"),
        "tr": .init(
            openDraft: "Taslağı Reveal'da açmak için dokunun",
            nothingTaken: "Reveal bunu ekleyemedi. Nedenini görmek için dokunun",
            savedTitle: "Reveal'a kaydedildi",
            savedMessage: "Yeni bir taslakta devam etmek için Reveal'ı açın.",
            failedTitle: "Reveal'a eklenemedi",
            failedMessage: "Nedenini görmek için Reveal'ı açın.",
            ok: "Tamam"),
        "uk": .init(
            openDraft: "Торкніться, щоб відкрити чернетку в Reveal",
            nothingTaken: "Reveal не вдалося це прикріпити. Торкніться, щоб побачити чому",
            savedTitle: "Збережено в Reveal",
            savedMessage: "Відкрийте Reveal, щоб продовжити в новій чернетці.",
            failedTitle: "Не вдалося прикріпити в Reveal",
            failedMessage: "Відкрийте Reveal, щоб побачити чому.",
            ok: "OK"),
        "zh-Hans": .init(
            openDraft: "轻点以在 Reveal 中打开草稿",
            nothingTaken: "Reveal 无法附加此内容。轻点查看原因",
            savedTitle: "已保存到 Reveal",
            savedMessage: "打开 Reveal 以在新草稿中继续。",
            failedTitle: "无法附加到 Reveal",
            failedMessage: "打开 Reveal 查看原因。",
            ok: "好"),
        "zh-Hant": .init(
            openDraft: "點一下以在 Reveal 中開啟草稿",
            nothingTaken: "Reveal 無法附加此內容。點一下查看原因",
            savedTitle: "已儲存到 Reveal",
            savedMessage: "開啟 Reveal 以在新草稿中繼續。",
            failedTitle: "無法附加到 Reveal",
            failedMessage: "開啟 Reveal 查看原因。",
            ok: "好"),
    ]
}
