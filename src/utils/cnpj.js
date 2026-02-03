const normalizeCnpj = (value) => {
  if (!value) {
    return null;
  }

  // Remove qualquer caractere não numérico.
  const digits = String(value).replace(/\D/g, '');
  if (digits.length === 0) {
    return null;
  }

  return digits;
};

module.exports = { normalizeCnpj };
