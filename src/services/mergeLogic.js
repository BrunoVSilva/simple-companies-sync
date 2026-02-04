const pickPrimaryCompany = (companies) => {
  if (!companies || companies.length === 0) {
    throw new Error('No companies provided for merge logic.');
  }

  // Preferimos o ID numérico mais baixo pois representa o registro mais antigo.
  // Isso preserva o histórico original e associações mais antigas.
  const sortable = companies.map((company) => {
    const parsedId = Number.parseInt(company.hubspot_id, 10);
    return {
      ...company,
      parsedId: Number.isNaN(parsedId) ? null : parsedId,
    };
  });

  const withNumericId = sortable.filter((company) => company.parsedId !== null);

  if (withNumericId.length > 0) {
    // Retorna o registro com menor ID (mais antigo)
    return withNumericId.reduce((oldest, current) =>
      current.parsedId < oldest.parsedId ? current : oldest
    );
  }

  // Fallback: se ID não for numérico, usamos o updated_at mais antigo.
  return sortable.reduce((oldest, current) =>
    new Date(current.updated_at) < new Date(oldest.updated_at) ? current : oldest
  );
};

module.exports = { pickPrimaryCompany };
