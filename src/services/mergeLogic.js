const pickPrimaryCompany = (companies) => {
  if (!companies || companies.length === 0) {
    throw new Error('No companies provided for merge logic.');
  }

  // Preferimos o ID numérico mais alto pois tende a representar o registro mais recente.
  const sortable = companies.map((company) => {
    const parsedId = Number.parseInt(company.hubspot_id, 10);
    return {
      ...company,
      parsedId: Number.isNaN(parsedId) ? null : parsedId,
    };
  });

  const withNumericId = sortable.filter((company) => company.parsedId !== null);

  if (withNumericId.length > 0) {
    return withNumericId.reduce((latest, current) =>
      current.parsedId > latest.parsedId ? current : latest
    );
  }

  // Fallback: se ID não for numérico, usamos o updated_at mais recente.
  return sortable.reduce((latest, current) =>
    new Date(current.updated_at) > new Date(latest.updated_at) ? current : latest
  );
};

module.exports = { pickPrimaryCompany };
