const htmlEntities = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (character) => htmlEntities[character]);

export default escapeHtml;
