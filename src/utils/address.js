const trim = (value) => String(value ?? "").trim();

const composeAddress = ({
  houseNumber,
  streetName,
  city,
  county,
  region,
  postcode,
  zipCode,
  address,
} = {}) => {
  const composed = [
    trim(houseNumber),
    trim(streetName),
    trim(city),
    trim(county || region),
    trim(postcode || zipCode),
  ]
    .filter(Boolean)
    .join(", ");

  return composed || trim(address);
};

const normalizeAddressFields = (payload = {}) => {
  const houseNumber = trim(payload.houseNumber) || null;
  const streetName = trim(payload.streetName) || null;
  const city = trim(payload.city) || null;
  const county = trim(payload.county ?? payload.region) || null;
  const postcode = trim(payload.postcode ?? payload.zipCode) || null;
  const address = composeAddress({
    houseNumber,
    streetName,
    city,
    county,
    postcode,
    address: payload.address,
  });

  return {
    houseNumber,
    streetName,
    city,
    region: county,
    zipCode: postcode,
    address: address || trim(payload.address) || "",
  };
};

const attachAddressParts = async (prisma, user) => {
  if (!user?.id) return user;
  if (user.houseNumber != null || user.streetName != null) return user;

  try {
    const rows = await prisma.$queryRaw`
      SELECT "houseNumber", "streetName"
      FROM users
      WHERE id = ${user.id}
      LIMIT 1
    `;
    const extra = rows?.[0] || {};
    return {
      ...user,
      houseNumber: extra.houseNumber ?? null,
      streetName: extra.streetName ?? null,
    };
  } catch {
    return user;
  }
};

module.exports = { composeAddress, normalizeAddressFields, attachAddressParts };
