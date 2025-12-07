function parseCodeSystem(jsonData) {

  if (!jsonData || !jsonData.concept || !Array.isArray(jsonData.concept)) {

    return [];

  }



  return jsonData.concept.map(item => ({

    code: item.code || "",

    term: item.display || "",

    definition: item.definition || ""

  }));

}
module.exports = parseCodeSystem;