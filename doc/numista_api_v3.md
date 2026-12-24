# Numista API Documentation (3.36.4)

> Documentation de l'API REST de [Numista](https://www.numista.com), reconstituée à partir d'une copie de la page « API docs by Redocly ».
> Spécification OpenAPI : voir le lien « Download OpenAPI specification » de la page d'origine.

Numista provides a REST API to access the numismatic catalogue and collection data programmatically. The functionalities include coin search, coin identification by image, coin pricing, and coin collection management.

---

## Table des matières

- [Get started](#get-started)
- [Authentication](#authentication)
  - [API key](#api-key)
  - [User authentication (OAuth 2.0)](#user-authentication)
- [Catalogue](#catalogue)
  - [Search the catalogue — `GET /types`](#search-the-catalogue)
  - [Get details about a type — `GET /types/{type_id}`](#get-details-about-a-type)
  - [Get the issues of a type — `GET /types/{type_id}/issues`](#get-the-issues-of-a-type)
  - [Get prices — `GET /types/{type_id}/issues/{issue_id}/prices`](#get-prices)
  - [Get sales — `GET /types/{type_id}/sales_records`](#get-sales)
  - [Get the list of issuers — `GET /issuers`](#get-the-list-of-issuers)
  - [Get the list of mints — `GET /mints`](#get-the-list-of-mints)
  - [Get details about a mint — `GET /mints/{mint_id}`](#get-details-about-a-mint)
  - [Get the list of the object types — `GET /object_types`](#get-the-list-of-the-object-types)
  - [Get the list of reference catalogues — `GET /catalogues`](#get-the-list-of-reference-catalogues)
  - [Search the catalogue by image — `POST /search_by_image`](#search-the-catalogue-by-image)
- [Literature](#literature)
  - [Get details about a publication — `GET /publications/{id}`](#get-details-about-a-publication)
- [OAuth](#oauth)
  - [Get the OAuth access token — `GET /oauth_token`](#get-the-oauth-access-token)
- [User](#user)
  - [Get details about a user — `GET /users/{user_id}`](#get-details-about-a-user)
  - [Get the list of collections of a user — `GET /users/{user_id}/collections`](#get-the-list-of-collections-of-a-user)
  - [Get the items owned by a user — `GET /users/{user_id}/collected_items`](#get-the-items-owned-by-a-user)
  - [Add an item in the user collection — `POST /users/{user_id}/collected_items`](#add-an-item-in-the-user-collection)
  - [Get an item in a user's collection — `GET /users/{user_id}/collected_items/{item_id}`](#get-an-item-in-a-users-collection)
  - [Edit an item in a user's collection — `PATCH /users/{user_id}/collected_items/{item_id}`](#edit-an-item-in-a-users-collection)
  - [Delete an item from a user's collection — `DELETE /users/{user_id}/collected_items/{item_id}`](#delete-an-item-from-a-users-collection)
- [Catalogue Edition](#catalogue-edition)
  - [Add a type to the catalogue — `POST /types`](#add-a-type-to-the-catalogue)
  - [Add an issue — `POST /types/{type_id}/issues`](#add-an-issue)
- [Deprecated](#deprecated)
  - [`GET /coins`](#search-for-coins-deprecated)
  - [`POST /coins`](#add-a-coin-to-the-catalogue-deprecated)
  - [`GET /coins/{coin_id}`](#find-a-coin-by-id-deprecated)
  - [`GET /coins/{coin_id}/issues`](#find-the-issues-of-a-coin-deprecated)
  - [`POST /coins/{coin_id}/issues`](#add-a-coin-issue-deprecated)
  - [`GET /users/{user_id}/collected_coins`](#get-the-coins-owned-by-a-user-deprecated)

---

## Get started

The API is available at:

```
https://api.numista.com/v3
```

For example, the data about the 1 thaler coin from the Free imperial city of Mühlhausen (N# 95420) can be retrieved at `https://api.numista.com/v3/types/95420`:

```bash
curl -X GET "https://api.numista.com/v3/types/95420" \
  -H "Numista-API-Key: YOUR_API_KEY"
```

An example Python script is available (`numista_api_example.py`). The script intends to illustrate how to use the Numista API. It is **not suitable for direct use in real applications**.

---

## Authentication

### API key

All requests to the Numista API should include your API key in an HTTP header named `Numista-API-Key`:

```
Numista-API-Key: YOUR_API_KEY
```

### User authentication

Some endpoints allow access to the personal data of a Numista user. In order to use these endpoints, you need to get authorization from the user via the **OAuth 2.0** protocol (see below) to get a temporary access token. The OAuth access token should be provided as a bearer token in the HTTP header named `Authorization`:

```
Authorization: Bearer YOUR_ACCESS_TOKEN
```

Two types of OAuth authentication are available: **authorization code** and **client credentials**.

#### Authorization code

**Step 1 — Redirect the user** to the page:

```
https://{language}.numista.com/api/oauth_authorize.php?response_type=code&client_id={client_id}&redirect_uri={redirect_uri}&scope={scope}&state={state}
```

where:

| Placeholder | Description |
|---|---|
| `{language}` | 2-letter language code (`en`, `es` or `fr`) |
| `{client_id}` | Client ID which was assigned to your application and provided together with your API key |
| `{redirect_uri}` | URI to redirect back the user to your application after they authenticate |
| `{scope}` | Comma-separated list of permissions you are requesting (e.g. `view_collection`) |
| `{state}` | A value of your choice, which will be echoed in the redirection back to the redirect URI |

On that page, the user will be prompted whether they allow your application to get the requested permissions. If the user is successfully authenticated and grants the authorization, they will be redirected back to the redirect URI you provided with the following elements in the query string:

- `code`: the authorization code
- `state`: the same state value as you provided previously

Your application should verify that the returned value for `state` matches the value sent in the redirection.

**Step 2 — Exchange the code for an access token** by calling the endpoint [`/oauth_token`](#get-the-oauth-access-token) with the following parameters:

| Parameter | Value |
|---|---|
| `grant_type` | `authorization_code` |
| `code` | The code you received in the query string of the back redirection described above |
| `client_id` | The client ID assigned to your application and provided together with your API key |
| `client_secret` | Your API key |
| `redirect_uri` | The redirection URI you specified for the step described above |

#### Client credentials

To authenticate to your own account, call directly the endpoint [`/oauth_token`](#get-the-oauth-access-token) with the following parameters:

| Parameter | Value |
|---|---|
| `grant_type` | `client_credentials` |
| `scope` | Comma-separated list of permissions you are requesting (e.g. `view_collection`) |

---

## Catalogue

The API endpoints in this section allow to access the data of the Numista catalogue of coins, banknotes and exonumia.

---

### Search the catalogue

`GET /types`

Search the catalogue for coin, banknote, and exonumia types. **At least one of the following parameters should be provided:** `q`, `issuer`, `catalogue`, `date`, or `year`.

**Authorization:** `ApiKeyAuth`

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language |
| `q` | string | | | Search query |
| `object_type` | integer | | | ID of an object type. If provided, only the objects of this type are returned. For example, the ID `147` can be used to search for coins only. See the endpoint [`/object_types`](#get-the-list-of-the-object-types) to get the list of possible values. |
| `issuer` | string | | | Issuer code. If provided, only the types from the given issuer are returned. |
| `catalogue` | integer | | | ID of a reference catalogue. If provided, only the types referenced in the given catalogue are returned. |
| `number` | string | | | Number of the searched type in a reference catalogue. This parameter works only with the other parameter `catalogue`. |
| `ruler` | integer | | | ID of a ruler. If provided, only the types issued by this ruler are returned. |
| `material` | integer | | | ID of a material. If provided, only the types made of this material are returned. |
| `year` | string | | | Year (for example `"1302"`), or a range of years (for example `"1800-1850"`), **as written on the item**. |
| `date` | string | | | Year of the Gregorian calendar when the type was issued, or a range of years (for example `"1789"`, `"800-900"`). |
| `size` | string | | | Diameter of the item (or largest dimension for non-round objects) in millimetres, or a range of diameters (for example `"10.5"`, `"9-11"`). |
| `weight` | string | | | Weight of the item in grams, or a range of weights (for example `"31.1"`, `"10-12"`). |
| `category` | string | | `coin`, `banknote`, `exonumia` | **Deprecated.** Use the parameter `object_type` instead. |
| `order` | string | `value` | `value`, `ruler`, `type`, `reference`, `date`, `relevance` | Order in which the results are sorted (see below). |
| `page` | integer | `1` | | Page of results |
| `count` | integer (≤ 100) | `50` | | Number of results per page |

**Values of `order`:**

- `value`: Sort by issuer, currency, denomination.
- `ruler`: Sort by issuer, ruler, currency, denomination.
- `reference`: Sort by issuer, then by the reference number in the specified catalogue, if provided; otherwise, by the first reference number.
- `date`: Sort by issuer, date of first issue.
- `relevance`: Sort by best match. Available only if `q` is provided; otherwise, the order `value` is used.

#### Responses

| Code | Description |
|---|---|
| **200** | Search results |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `count` | integer | ✅ | Total count of results |
| `types` | array of objects | ✅ | List of results on the given page |

**Response sample (200)**

```json
{
  "count": 2,
  "types": [
    {},
    {}
  ]
}
```

---

### Get details about a type

`GET /types/{type_id}`

Retrieve the details about a specific type in the catalogue.

**Authorization:** `ApiKeyAuth`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `type_id` | integer | ✅ | ID of the type to fetch |

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language |

#### Responses

| Code | Description |
|---|---|
| **200** | The type has been found. Details are present in body. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The type with the given ID was not found |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | integer | ✅ | Unique ID of the type on Numista |
| `url` | string | | URL to the type on Numista |
| `title` | string | ✅ | Title of the type |
| `object_type` | object (`object_type`) | | |
| `issuer` | object (`issuer`) | | |
| `issuing_entity` | object | | Issuing entity (bank, company, etc.) |
| `secondary_issuing_entity` | object | | Secondary issuing entity participating in the type release along with the primary one |
| `min_year` | integer | | First year the type was produced (in the Gregorian calendar) |
| `max_year` | integer | | Last year the type was produced (in the Gregorian calendar) |
| `value` | object | | Face value |
| `ruler` | array of objects | | Ruling authorities (emperor, queen, period, etc.) |
| `demonetization` | object | | Information about the demonetization of the coin or banknote |
| `shape` | string | | Shape |
| `composition` | object | | Composition (metallic content) |
| `technique` | object | | Manufacturing technique |
| `weight` | number (float) | | Weight in grams |
| `size` | number (float) | | Size in millimeters. For round items, this is the diameter. For other shapes, this is the main (largest) dimension. |
| `size2` | number (float) | | For items with a non-round shape, size of the second dimension in millimeters |
| `thickness` | number (float) | | Thickness of the coin in millimeters |
| `orientation` | string | | Enum: `coin`, `medal`, `variable`, `three`, `nine`. Orientation of the coin (`coin`, `medal`, `three` (3 o'clock), `nine` (9 o'clock), or `variable`) |
| `obverse` | object (`coin_side`) | | |
| `reverse` | object (`coin_side`) | | |
| `edge` | object (`coin_side`) | | |
| `watermark` | object (`coin_side`) | | |
| `mints` | array of objects | | Mints where the coin was minted |
| `printers` | array of objects | | Printers where the banknote was printed |
| `series` | string | | For types which are part of a series, the name of the series |
| `commemorated_topic` | string | | For commemorated types, short description of the commemorated topic (event, person, etc.) |
| `comments` | string | | General comments about the type (HTML format) |
| `related_types` | array of objects | | List of related types |
| `tags` | array of strings | | List of tags |
| `references` | array of objects (`reference`) | | References of the type in other catalogues |
| `category` | string | | **Deprecated.** Enum: `coin`, `banknote`, `exonumia`. Category |
| `type` | string | | **Deprecated.** Type |

**Response sample (200)**

> Le champ `comments` de l'exemple d'origine contient une longue liste de miniatures HTML (années 1858 à 1900) ; il a été abrégé ici avec `[…]`.

```json
{
  "id": 420,
  "url": "https://en.numista.com/420",
  "title": "5 Cents - Victoria",
  "issuer": {
    "code": "canada",
    "name": "Canada"
  },
  "min_year": 1858,
  "max_year": 1901,
  "ruler": [
    {}
  ],
  "value": {
    "text": "5 Cents",
    "numeric_value": 0.05,
    "currency": {}
  },
  "demonetization": {
    "is_demonetized": false
  },
  "shape": "Round",
  "composition": {
    "text": "Silver (.925) (.925 silver .075 copper)"
  },
  "technique": {
    "text": "Milled"
  },
  "obverse": {
    "engravers": [],
    "description": "Head of the very young Queen Victoria wearing a laurel wreath, facing left.",
    "lettering": "VICTORIA DEI GRATIA REGINA.\r\nCANADA",
    "lettering_scripts": [],
    "unabridged_legend": "VICTORIA DEI GRATIA REGINA",
    "lettering_translation": "Victoria Queen by the grace of God\n",
    "picture": "https://en.numista.com/catalogue/photos/canada/1009-original.jpg",
    "thumbnail": "https://en.numista.com/catalogue/photos/canada/1009-180.jpg",
    "picture_copyright": "Heritage Auctions",
    "picture_copyright_url": "http://www.ha.com"
  },
  "reverse": {
    "engravers": [],
    "description": "The face value surrounded by two maple boughs and the crown of Queen Victoria",
    "lettering": "5\r\nCENTS\r\n1858",
    "lettering_scripts": [],
    "picture": "https://en.numista.com/catalogue/photos/canada/1010-original.jpg",
    "thumbnail": "https://en.numista.com/catalogue/photos/canada/1010-180.jpg",
    "picture_copyright": "Heritage Auctions",
    "picture_copyright_url": "http://www.ha.com"
  },
  "comments": "1858<br />\n<a href=\"https://en.numista.com/catalogue/images/6229f47e5a745.jpg\"><img src=\"https://en.numista.com/catalogue/images/miniatures/6229f47e5a745.jpg\" alt=\"\" width=\"200\" height=\"150\" /></a><br />\n1870<br />\n[…]\n1900<br />\n<a href=\"https://en.numista.com/catalogue/images/6229f5b00d019.jpg\"><img src=\"https://en.numista.com/catalogue/images/miniatures/6229f5b00d019.jpg\" alt=\"\" width=\"200\" height=\"150\" /></a>",
  "tags": [
    "Crown",
    "Wreath"
  ],
  "references": [
    {},
    {}
  ],
  "weight": 1.167,
  "size": 15.494,
  "thickness": 0.7,
  "orientation": "coin",
  "edge": {
    "description": "Reeded"
  },
  "mints": [
    {},
    {}
  ],
  "category": "coin",
  "type": "Standard circulation coin"
}
```

---

### Get the issues of a type

`GET /types/{type_id}/issues`

The types in the catalogue have one or more issues for the different years, mintmarks and varieties.

**Authorization:** `ApiKeyAuth`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `type_id` | integer | ✅ | ID of the type to fetch the issues from |

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language |

#### Responses

| Code | Description |
|---|---|
| **200** | The type has been found. Details about the issues are present in body. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The type with the given ID was not found |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`) — array of issues

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | integer | ✅ | Unique ID of the issue on Numista |
| `is_dated` | boolean | | Informs whether the issuance year is present on the issue |
| `year` | integer | | Issuance year as written on the coin, if the issue is dated |
| `gregorian_year` | integer | | Issuance year in Gregorian calendar, if the issue is dated |
| `month` | integer (1..12) | | Issuance month in Gregorian calendar, if the issue is dated by month |
| `day` | integer (1..31) | | Issuance day in Gregorian calendar, if the issue is dated by day |
| `min_year` | integer | | First year of issuance in Gregorian calendar, if the issue is non dated |
| `max_year` | integer | | Last year of issuance in Gregorian calendar, if the issue is non dated |
| `mint_letter` | string | | Mint letter |
| `marks` | array of objects | | List of marks (mint master mark, privy mark, die mark, etc.) |
| `signatures` | array of objects | | List of signatures on the banknote |
| `mintage` | integer | | Quantity produced |
| `references` | array of objects (`reference`) | | References of the issue in other catalogues |
| `comment` | string | | Comment about the issue |

**Response sample (200)**

```json
[
  {
    "id": 51757,
    "is_dated": true,
    "year": 1823,
    "gregorian_year": 1823,
    "mint_letter": "R",
    "mintage": 1700000,
    "references": [],
    "comment": "Rio de Janeiro"
  },
  {
    "id": 51759,
    "is_dated": true,
    "year": 1824,
    "gregorian_year": 1824,
    "mint_letter": "R",
    "mintage": 4955564,
    "references": [],
    "comment": "Rio de Janeiro"
  },
  {
    "id": 51758,
    "is_dated": true,
    "year": 1824,
    "gregorian_year": 1824,
    "mint_letter": "R",
    "references": [],
    "comment": "Rio de Janeiro, BRSA"
  },
  {
    "id": 51767,
    "is_dated": true,
    "year": 1825,
    "gregorian_year": 1825,
    "mint_letter": "B",
    "mintage": 581808,
    "references": [],
    "comment": "Bahia"
  },
  {
    "id": 51760,
    "is_dated": true,
    "year": 1825,
    "gregorian_year": 1825,
    "mint_letter": "R",
    "mintage": 9053601,
    "references": [],
    "comment": "Rio de Janeiro"
  }
]
```

---

### Get prices

`GET /types/{type_id}/issues/{issue_id}/prices`

Get estimates for the price of an issue, depending on the grade.

**Authorization:** `ApiKeyAuth`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `type_id` | integer | ✅ | ID of the type |
| `issue_id` | integer | ✅ | ID of the issue |

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `currency` | string | `EUR` | | 3-letter ISO 4217 currency code |
| `lang` | string | `en` | `en`, `es`, `fr` | Language |

#### Responses

| Code | Description |
|---|---|
| **200** | The issue has been found. Prices are present in the body. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The issue with given ID was not found |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `currency` | string | ✅ | 3-letter ISO 4217 code of the currency in which the prices are provided |
| `prices` | array of objects | ✅ | List of zero or more prices for each grade |

**Response sample (200)**

```json
{
  "currency": "EUR",
  "prices": [
    {},
    {},
    {}
  ]
}
```

---

### Get sales

`GET /types/{type_id}/sales_records`

Get details of past sales of this type.

**Authorization:** `ApiKeyAuth`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `type_id` | integer | ✅ | ID of the type |

#### Query parameters

| Name | Type | Default | Description |
|---|---|---|---|
| `issue_id` | integer | | ID of the issue. If provided, only sales of this issue are returned. |
| `currency` | string | | 3-letter ISO 4217 currency code. If provided, sales prices are converted into this currency. |
| `page` | integer | `1` | Page of results |
| `count` | integer (≤ 500) | `50` | Number of results per page |

#### Responses

| Code | Description |
|---|---|
| **200** | The type has been found. Sales records are present in the body. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The type with given ID was not found |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `sales_count` | integer | ✅ | Number of sales records |
| `sales_records` | array of objects | ✅ | List of sales records with details |

**Response sample (200)**

```json
{
  "sales_count": 3,
  "sales_records": [
    {},
    {},
    {}
  ]
}
```

---

### Get the list of issuers

`GET /issuers`

Retrieve the details about all the issuing countries and territories.

**Authorization:** `ApiKeyAuth`

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language |

#### Responses

| Code | Description |
|---|---|
| **200** | The list of issuers could be retrieved |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `count` | integer | ✅ | Count of issuers |
| `issuers` | array of objects | ✅ | List of issuers |

**Response sample (200)**

```json
{
  "count": 4239,
  "issuers": [
    {},
    {},
    {},
    {}
  ]
}
```

---

### Get the list of mints

`GET /mints`

Retrieve the details about all the mints.

**Authorization:** `ApiKeyAuth`

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language |

#### Responses

| Code | Description |
|---|---|
| **200** | The list of mints |
| **401** | Invalid or missing API key |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `count` | integer | ✅ | Count of mints |
| `mints` | array of objects (`mint`) | ✅ | |

**Response sample (200)**

```json
{
  "count": 4035,
  "mints": [
    {},
    {},
    {}
  ]
}
```

---

### Get details about a mint

`GET /mints/{mint_id}`

Retrieve the details about a specific mint.

**Authorization:** `ApiKeyAuth`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `mint_id` | integer | ✅ | ID of the mint |

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language |

#### Responses

| Code | Description |
|---|---|
| **200** | Details about the mint |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The mint with the given ID was not found |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | integer | ✅ | Unique ID of the mint at Numista |
| `name` | string | | Name of the mint in the chosen language |
| `local_name` | string | | Name of the mint in the local language |
| `place` | string | | Place where the mint is located |
| `country` | object (`issuer`) | | |
| `start_year` | integer | | First year of operation of the mint |
| `end_year` | integer | | Last year of operation of the mint. The special value `9999` denotes that the mint is still in activity. |
| `nomisma_id` | string | | Nomisma ID of the mint |
| `wikidata_id` | string | | Wikidata ID of the mint or the place |

**Response sample (200)**

```json
{
  "id": 1,
  "place": "Munich (München), Germany",
  "country": {
    "code": "allemagne",
    "name": "Germany, Federal Republic of"
  },
  "start_year": 1158,
  "end_year": 9999,
  "nomisma_id": "munich",
  "wikidata_id": "Q812404"
}
```

---

### Get the list of the object types

`GET /object_types`

Retrieve the list of all the object types used to categorize objects in the Numista catalogue.

**Authorization:** `ApiKeyAuth`

#### Responses

| Code | Description |
|---|---|
| **200** | The list of object types |
| **401** | Invalid or missing API key |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `count` | integer | ✅ | Count of object types |
| `object_types` | array of objects | ✅ | |

**Response sample (200)**

```json
{
  "count": 158,
  "object_types": [
    {},
    {},
    {}
  ]
}
```

---

### Get the list of reference catalogues

`GET /catalogues`

Retrieve the list of all the reference catalogues used for cross-reference in the catalogue.

**Authorization:** `ApiKeyAuth`

#### Responses

| Code | Description |
|---|---|
| **200** | The list of catalogues |
| **401** | Invalid or missing API key |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `count` | integer | ✅ | Count of catalogues |
| `catalogues` | array of objects | ✅ | |

**Response sample (200)**

```json
{
  "count": 1268,
  "catalogues": [
    {},
    {},
    {}
  ]
}
```

---

### Search the catalogue by image

`POST /search_by_image`

Find the coin, banknote, and exonumia types that match the input image(s).

> ⚠️ **Search by image is a paid feature.** See the pricing page for more information.

**Authorization:** `ApiKeyAuth`

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language |
| `activate_experimental_features` | boolean | `false` | | Activate experimental features (beta version). If this parameter is included, the system will attempt to determine the year and grade. Note that the response time may be longer. |

#### Request body (`application/json`, required)

The request body contains a list of one or two input images for the obverse and/or the reverse. Images are provided in **JPEG or PNG** format with **base64** encoding. Images should have a size smaller than **1024 px × 1024 px**. For best results, the coin on the image should be correctly rotated.

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `category` | string | | | Enum: `coin`, `banknote`, `exonumia`. Catalogue category |
| `images` | array of objects (1..2 items) | ✅ | | List of one or two input images in JPEG or PNG format with base64 encoding |
| `max_results` | integer (1..100) | | `100` | Maximum number of results. Note that the API may return fewer results than the specified maximum if fewer matching types are found. |

**Request sample**

```json
{
  "category": "coin",
  "images": [
    {},
    {}
  ]
}
```

#### Responses

| Code | Description |
|---|---|
| **200** | Search results |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **403** | Your API key is not activated for using this API endpoint. |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `count` | integer | ✅ | Total count of results |
| `types` | array of objects | ✅ | List of results |
| `experimental_tentative_year` | integer or null | | Year of the coin, or `null` if the year could not be determined. Experimental feature (beta). Returned only if `activate_experimental_features` was included in the query. |
| `experimental_tentative_grade` | string or null | | Enum: `g`, `vg`, `f`, `vf`, `xf`, `au`, `unc`, `null`. Approximate grade of the coin, or `null` if it could not be determined. Experimental feature (beta). Returned only if `activate_experimental_features` was included in the query. |

**Response sample (200)**

```json
{
  "count": 2,
  "types": [
    {},
    {}
  ],
  "experimental_tentative_year": 1900,
  "experimental_tentative_grade": "vf"
}
```

---

## Literature

The API endpoints in this section allow to access the data of the Numista catalogue of numismatic literature.

---

### Get details about a publication

`GET /publications/{id}`

Retrieve the details about a specific item in the literature catalogue.

**Authorization:** `ApiKeyAuth`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `id` | string | ✅ | Numista ID of the publication to fetch, starting with `"L"` followed by 6 digits. |

#### Responses

| Code | Description |
|---|---|
| **200** | The publication has been found. Details are present in body. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter. |
| **401** | Invalid or missing API key. |
| **404** | The publication with given ID was not found. |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Description |
|---|---|---|
| `id` | string | Unique ID of the publication on Numista |
| `url` | string (uri) | URL of the publication entry |
| `type` | string | Enum: `volume`, `article`, `volume_group`, `article_group`. Type of publication (see below) |
| `title` | string | Title of the publication |
| `translated_title` | string | Title of the publication translated into English |
| `volume_number` | string | Number or specific title the volume has within its volume group (only for volumes) |
| `subtitle` | string | Subtitle of the publication (only for volumes) |
| `translated_subtitle` | string | Subtitle translated into English (only for volumes) |
| `edition` | string | Edition information (only for volumes) |
| `languages` | array of strings | Languages the publication is written in, denoted by their ISO 639 (alpha-2) code |
| `year` | integer | Year of publication (for volumes and articles) |
| `page_count` | integer | Total number of pages (only for volumes) |
| `pages` | string | Page range (only for articles) |
| `cover` | string | Enum: `softcover`, `hardcover`, `spiral`, `hidden_spiral`. Type of cover (only for volumes) |
| `isbn10` | string | ISBN-10 code (only for volumes) |
| `isbn13` | string | ISBN-13 code (only for volumes) |
| `issn` | string | ISSN code (only for volume groups) |
| `oclc_number` | string | OCLC catalogue number (for volumes and articles) |
| `contributors` | array of objects | List of contributors (for volumes and articles) |
| `publishers` | array of objects | Information about the publishers (for volumes) |
| `publication_places` | array of objects | Places where the volume was released (for volumes) |
| `part_of` | array of objects | For articles: the volume in which the article was published and/or optionally a series it belongs to. For volumes: an optional volume group which gathers the volumes of a book published in multiple volumes, in multiple editions, or as part of a book collection. |
| `bibliographical_notice` | string | HTML-formatted bibliographical notice |
| `homepage_url` | string | URL of the website representing the publication (for volumes) |
| `download_urls` | array of strings (uri) | List of URLs where the publication can be downloaded (for volumes and articles) |

**Publication types (`type`):**

- **Volume** — the basic unit of the catalogue, representing a single book, one volume of a multi-volume set, or an issue of a periodical.
- **Volume group** — a collection of volumes representing multi-volume works, series, or periodicals.
- **Article** — a self-contained text with its own title and author(s), included within a volume.
- **Article group** — a collection of articles that together form a work published in multiple parts.

**Response sample (200) — Example of a volume (book)**

```json
{
  "id": "L106610",
  "url": "https://numista.com/L106610",
  "type": "volume",
  "title": "Cast Chinese Coins",
  "edition": "2nd edition",
  "languages": [
    "en"
  ],
  "year": 2017,
  "page_count": 453,
  "cover": "softcover",
  "isbn10": "1787194949",
  "isbn13": "9781787194946",
  "oclc_number": "1000342699",
  "contributors": [
    {}
  ],
  "publishers": [
    {}
  ],
  "publication_places": [
    {}
  ],
  "part_of": [
    {}
  ],
  "bibliographical_notice": "David Hartill; 2017. Cast Chinese Coins (2nd Edition). Self-published, London, United Kingdom."
}
```

---

## OAuth

Authenticate a Numista user with OAuth 2.0.

---

### Get the OAuth access token

`GET /oauth_token`

In order to access the data of a Numista user, you will need to authenticate using the OAuth 2.0 protocol. See the section [Authentication](#authentication) above.

Two types of authentications are available: **authorization code** and **client credentials**.

**"Authorization code" flow** — call `/oauth_token` with:

- `grant_type` is `"authorization_code"`.
- `code` is the code you received in the query string of the back redirection described above.
- `client_id` is the client ID which was assigned to your application and provided together with your API key.
- `client_secret` is your API key.
- `redirect_uri` is the redirection URI you specified for the step described above.

**"Client credentials" flow** — call `/oauth_token` with:

- `grant_type` is `"client_credentials"`.
- `scope` is a comma-separated list of permissions you are requesting (e.g. `view_collection`).

You may use the resulting access token for all subsequent API calls which need user authentication. The access token should be provided in the HTTP header of the subsequent API calls according to the following model:

```
Authorization: Bearer {access_token}
```

The access token has a limited validity period. The lifetime of the access token is indicated in the response of the API.

**Authorization:** `ApiKeyAuth`

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `grant_type` | string | `authorization_code` | `authorization_code`, `client_credentials` | Grant type `authorization_code` (default) or `client_credentials` |
| `code` | string | | | For grant type `authorization_code`: the authorization code (mandatory for this grant type) |
| `client_id` | string | | | For grant type `authorization_code`: client ID (mandatory for this grant type) |
| `client_secret` | string | | | For grant type `authorization_code`: client secret, which is the same as the API key (mandatory for this grant type) |
| `redirect_uri` | string | | | For grant type `authorization_code`: repeat the redirect URI used to get the authorization code (mandatory for this grant type) |
| `scope` | string | | | A comma-separated list of permissions you are requesting (e.g. `view_collection`) (for grant type `client_credentials`) |

#### Responses

| Code | Description |
|---|---|
| **200** | A token is provided to access the data of a Numista user |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `access_token` | string | ✅ | Token granting access to the data of a Numista user |
| `token_type` | string | ✅ | Type of token (`"bearer"`) |
| `expires_in` | integer | ✅ | Delay in seconds before the token expires |
| `user_id` | integer | ✅ | ID of the user who authenticated |

**Response sample (200)**

```json
{
  "access_token": "b85cb9515e4d3215cd22f2a2771235f759978f0f",
  "token_type": "bearer",
  "expires_in": 7776000,
  "user_id": 2104
}
```

---

## User

The API endpoints in this section allow to access data about the Numista users and their collection.

---

### Get details about a user

`GET /users/{user_id}`

**Authorization:** `ApiKeyAuth`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `user_id` | integer | ✅ | ID of the user |

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language |

#### Responses

| Code | Description |
|---|---|
| **200** | The user information are returned |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The user with given ID does not exist. |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `username` | string | ✅ | User name |
| `avatar` | string | ✅ | URL to the avatar picture of the user |

**Response sample (200)**

```json
{
  "username": "demo",
  "avatar": "https://en.numista.com/forum/avatars/183219764755b257d9cf3b7.png"
}
```

---

### Get the list of collections of a user

`GET /users/{user_id}/collections`

A user can organize their items in multiple collections.

This functionality requires the OAuth 2.0 authentication with the scope `view_collection`.

**Authorization:** `ApiKeyAuth` + `OAuth2`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `user_id` | integer | ✅ | ID of the user |

#### Responses

| Code | Description |
|---|---|
| **200** | The collections are returned |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The user with given ID does not exist. |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `count` | integer | ✅ | Number of collections |
| `collections` | array of objects (`collection`) | ✅ | List of collections |

**Response sample (200)**

```json
{
  "count": 3,
  "collections": [
    {},
    {},
    {}
  ]
}
```

---

### Get the items owned by a user

`GET /users/{user_id}/collected_items`

Retrieve the details about all the items (coins, banknotes, pieces of exonumia) collected by the user. This functionality requires the OAuth 2.0 authentication with the scope `view_collection`.

**Authorization:** `ApiKeyAuth` + `OAuth2`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `user_id` | integer | ✅ | ID of the user |

#### Query parameters

| Name | Type | Values | Description |
|---|---|---|---|
| `category` | string | `coin`, `banknote`, `exonumia` | Category. If provided, only items of the given category are returned. |
| `type` | integer | | Type ID. If provided, only items of the given type are returned. |
| `collection` | integer | | Collection ID. If provided, only items in the given collection are returned. |

#### Responses

| Code | Description |
|---|---|
| **200** | The list of items in the user collection is returned. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The user with given ID does not exist. |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `item_count` | integer | ✅ | Count of items owned by the user |
| `item_for_swap_count` | integer | ✅ | Count of items offered for swap by the user |
| `item_type_count` | integer | ✅ | Count of different types owned by the user |
| `item_type_for_swap_count` | integer | ✅ | Count of different types offered for swap by the user |
| `items` | array of objects (`collected_item`) | ✅ | List of items in the collection |

**Response sample (200)**

```json
{
  "item_count": 0,
  "item_for_swap_count": 0,
  "item_type_count": 0,
  "item_type_for_swap_count": 0,
  "items": [
    {}
  ]
}
```

---

### Add an item in the user collection

`POST /users/{user_id}/collected_items`

This functionality requires the OAuth 2.0 authentication with the scope `edit_collection`.

**Authorization:** `ApiKeyAuth` + `OAuth2`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `user_id` | integer | ✅ | ID of the user |

#### Request body (`application/json`, required)

Data related to the item to be added to the collection.

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `type` | integer | ✅ | | ID of the type of the item |
| `issue` | integer | | | ID of the issue of the item |
| `quantity` | integer | | `1` | Quantity of items |
| `grade` | string | | | Enum: `g`, `vg`, `f`, `vf`, `xf`, `au`, `unc`. Grade of the item |
| `for_swap` | boolean | | `false` | Indicate whether the item is available for swap |
| `private_comment` | string | | | Private comment |
| `public_comment` | string | | | Public comment |
| `price` | object (`price`) | | | |
| `collection` | integer | | | ID of the collection |
| `storage_location` | string | | | Storage location |
| `acquisition_place` | string | | | Acquisition place |
| `acquisition_date` | string (date) | | | Acquisition date (`YYYY-MM-DD`) |
| `serial_number` | string | | | Serial number |
| `internal_id` | string | | | Internal ID |
| `weight` | number (float) | | | Weight, g |
| `size` | number (float) | | | Size, mm |
| `axis` | integer | | | Axis, h (integers from 1 to 12) |
| `grading_details` | object | | | |

**Request sample**

```json
{
  "type": 11331,
  "issue": 63444,
  "quantity": 1,
  "grade": "vf",
  "for_swap": false,
  "private_comment": "Test with the API",
  "price": {
    "value": 76,
    "currency": "EUR"
  },
  "storage_location": "Minsk",
  "acquisition_place": "Babruysk",
  "acquisition_date": "2020-08-08",
  "serial_number": "123456789A",
  "internal_id": "Emergency reserve №12",
  "weight": 4.4,
  "size": 20.5,
  "axis": 6,
  "grading_details": {
    "grading_company": 2,
    "slab_grade": 13,
    "slab_number": "12345/3210",
    "cac_sticker": "Gold",
    "grading_designations": [],
    "grading_strike": 223,
    "grading_surface": 228
  }
}
```

#### Responses

| Code | Description |
|---|---|
| **201** | The item was added to the user collection. The item is described in the response body. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The user with given ID does not exist. |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**201 — Response schema** (`application/json`) — same schema as [`collected_item`](#collected_item-schema)

<a id="collected_item-schema"></a>

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | integer | ✅ | Unique ID of the item |
| `quantity` | integer | ✅ | Quantity of items |
| `type` | object | ✅ | Describe the type of the item |
| `issue` | object (`issue`) | | |
| `for_swap` | boolean | ✅ | Indicate whether the item is available for swap |
| `grade` | string | | Enum: `g`, `vg`, `f`, `vf`, `xf`, `au`, `unc`. Grade of the item |
| `private_comment` | string | | Private comment (not available if the user is not authenticated) |
| `public_comment` | string | | Public comment |
| `price` | object (`price`) | | |
| `collection` | object (`collection`) | | |
| `pictures` | array of objects | | List of pictures or PDF documents. PDF documents are available only if the user is authenticated. |
| `storage_location` | string | | Storage location |
| `acquisition_place` | string | | Acquisition place |
| `acquisition_date` | string (date) | | Acquisition date (`YYYY-MM-DD`) |
| `serial_number` | string | | Serial number |
| `internal_id` | string | | Internal ID |
| `weight` | number (float) | | Weight, g |
| `size` | number (float) | | Size, mm |
| `axis` | integer | | Axis, h (integers from 1 to 12) |
| `grading_details` | object | | |

**Response sample (201)**

```json
{
  "id": 48527092,
  "quantity": 1,
  "type": {
    "id": 11331,
    "title": "2 Sapèque",
    "category": "coin",
    "issuer": {}
  },
  "issue": {
    "id": 63444,
    "is_dated": true,
    "year": 1887,
    "gregorian_year": 1887,
    "mint_letter": "A",
    "mintage": 5000000
  },
  "for_swap": false,
  "grade": "vf",
  "private_comment": "My private comment",
  "acquisition_place": "Minsk",
  "acquisition_date": "2020-08-08",
  "weight": 4.4,
  "axis": 10,
  "grading_details": {
    "grading_company": {},
    "slab_grade": {},
    "slab_number": "12345/3210",
    "grading_designations": []
  }
}
```

---

### Get an item in a user's collection

`GET /users/{user_id}/collected_items/{item_id}`

Retrieve the details about a specific item collected by the user.

This functionality requires the OAuth 2.0 authentication with the scope `view_collection`.

**Authorization:** `ApiKeyAuth` + `OAuth2`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `user_id` | integer | ✅ | ID of the user |
| `item_id` | integer | ✅ | ID of the collected item |

#### Responses

| Code | Description |
|---|---|
| **200** | The item in the user collection is returned. (Schema: [`collected_item`](#collected_item-schema)) |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The user or item with given ID does not exist. |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**Response sample (200)**

```json
{
  "id": 48527092,
  "quantity": 1,
  "type": {
    "id": 11331,
    "title": "2 Sapèque",
    "category": "coin",
    "issuer": {}
  },
  "issue": {
    "id": 63444,
    "is_dated": true,
    "year": 1887,
    "gregorian_year": 1887,
    "mint_letter": "A",
    "mintage": 5000000
  },
  "for_swap": false,
  "grade": "vf",
  "private_comment": "My private comment",
  "acquisition_place": "Minsk",
  "acquisition_date": "2020-08-08",
  "weight": 4.4,
  "axis": 10,
  "grading_details": {
    "grading_company": {},
    "slab_grade": {},
    "slab_number": "12345/3210",
    "grading_designations": []
  }
}
```

---

### Edit an item in a user's collection

`PATCH /users/{user_id}/collected_items/{item_id}`

All fields in the request body are optional. Only the fields which are present will be updated.

This functionality requires the OAuth 2.0 authentication with the scope `edit_collection`.

**Authorization:** `ApiKeyAuth` + `OAuth2`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `user_id` | integer | ✅ | ID of the user |
| `item_id` | integer | ✅ | ID of the collected item |

#### Request body (`application/json`, required)

Item data which need to be edited.

| Field | Type | Default | Description |
|---|---|---|---|
| `type` | integer | | ID of the type of the item |
| `issue` | integer or null | | ID of the issue of the item, or `null` for undetermined issue |
| `quantity` | integer | `1` | Quantity of items |
| `grade` | string or null | | Enum: `g`, `vg`, `f`, `vf`, `xf`, `au`, `unc`, `null`. Grade of the item, or `null` for undetermined grade |
| `for_swap` | boolean | `false` | Indicate whether the item is available for swap |
| `private_comment` | string | | Private comment |
| `public_comment` | string | | Public comment |
| `price` | object or null | | Buying price |
| `collection` | integer | | ID of the collection |
| `storage_location` | string | | Storage location |
| `acquisition_place` | string | | Acquisition place |
| `acquisition_date` | string (date) | | Acquisition date (`YYYY-MM-DD`) |
| `serial_number` | string | | Serial number |
| `internal_id` | string | | Internal ID |
| `weight` | number (float) | | Weight, g |
| `size` | number (float) | | Size, mm |
| `axis` | integer | | Axis, h (integers from 1 to 12) |
| `grading_details` | object | | |

**Request sample**

```json
{
  "issue": null,
  "grade": "f",
  "price": {
    "value": 93,
    "currency": "USD"
  },
  "storage_location": "Minsk",
  "acquisition_place": "Babruysk",
  "acquisition_date": "2020-08-08",
  "serial_number": "123456789A",
  "internal_id": "Emergency reserve №12",
  "weight": 4.4,
  "size": 20.5,
  "axis": 6,
  "grading_details": {
    "grading_company": 1,
    "slab_grade": 387,
    "slab_number": "12321/0110",
    "grading_designations": []
  }
}
```

#### Responses

| Code | Description |
|---|---|
| **200** | The item had been edited. The updated item is described in the response body. (Schema: [`collected_item`](#collected_item-schema)) |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The user or item with given ID does not exist. |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**Response sample (200)**

```json
{
  "id": 48527092,
  "quantity": 1,
  "type": {
    "id": 11331,
    "title": "2 Sapèque",
    "category": "coin",
    "issuer": {}
  },
  "issue": {
    "id": 63444,
    "is_dated": true,
    "year": 1887,
    "gregorian_year": 1887,
    "mint_letter": "A",
    "mintage": 5000000
  },
  "for_swap": false,
  "grade": "vf",
  "private_comment": "My private comment",
  "acquisition_place": "Minsk",
  "acquisition_date": "2020-08-08",
  "weight": 4.4,
  "axis": 10,
  "grading_details": {
    "grading_company": {},
    "slab_grade": {},
    "slab_number": "12345/3210",
    "grading_designations": []
  }
}
```

---

### Delete an item from a user's collection

`DELETE /users/{user_id}/collected_items/{item_id}`

This functionality requires the OAuth 2.0 authentication with the scope `edit_collection`.

**Authorization:** `ApiKeyAuth` + `OAuth2`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `user_id` | integer | ✅ | ID of the user |
| `item_id` | integer | ✅ | ID of the collected item |

#### Responses

| Code | Description |
|---|---|
| **204** | The item has been deleted. |
| **401** | Invalid or missing API key |
| **404** | The user or item with given ID does not exist. |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**Response sample (401 / 404 / 429)**

```json
{
  "error_message": "This is an error message."
}
```

---

## Catalogue Edition

These endpoints allow to edit the content of the Numista catalogue. **A special permission is required to access them.**

---

### Add a type to the catalogue

`POST /types`

This endpoint allows to add a coin to the catalogue. It requires a specific permission associated to your API key. After adding a coin, you are required to add at least one issue with [`POST /types/{type_id}/issues`](#add-an-issue).

**Authorization:** `ApiKeyAuth`

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language of the response |

#### Request body (`application/json`, required)

Data related to the coin to add to the catalogue.

| Field | Type | Required | Description |
|---|---|---|---|
| `title` | array of objects (`localized_label`) | ✅ | Title of the type |
| `category` | string | ✅ | Enum: `coin`, `banknote`, `exonumia`. Category |
| `issuer` | object | | Issuer |
| `issuing_entity` | object | | Issuing entity |
| `type` | integer | | Type |
| `value` | object | | Face value |
| `ruling_authority` | array of objects (1..5 items) | | Ruling authorities (emperor, queen, period, etc.) |
| `shape` | object | | Shape |
| `composition` | object | | Composition (metallic content) |
| `technique` | object | | Manufacturing technique |
| `weight` | number (float) | | Weight in grams |
| `size` | number (float) | | Size (diameter) in millimeters |
| `thickness` | number (float) | | Thickness of the coin in millimeters |
| `orientation` | string | | Enum: `coin`, `medal`, `variable`, `three`, `nine`. Orientation of the coin (`coin`, `medal`, `three` (3 o'clock), `nine` (9 o'clock), or `variable`) |
| `demonetization` | object | | Inform whether the coin or banknote is demonetized |
| `calendar` | object | | Calendar to which the year visible on the type belongs |
| `obverse` | object (`type_side_update`) | | |
| `reverse` | object (`type_side_update`) | | |
| `edge` | object (`type_side_update`) | | |
| `watermark` | object (`type_side_update`) | | |
| `mints` | array of objects | | Mints where the coin was minted |
| `printers` | array of objects | | Printers where the banknote was printed |
| `series` | array of objects (`localized_label`) | | For types which are part of a series, the name of the series |
| `commemorated_topic` | array of objects (`localized_label`) | | For commemorated types, short description of the commemorated topic (event, person, etc.) |
| `comments` | array of objects (`localized_label`) | | General comments about the type (HTML format) |
| `related_types` | array of objects | | List of related types |
| `tags` | array of objects | | List of tags |
| `references` | array of objects (≤ 15 items) | | References of the type in other catalogues |

**Request sample**

```json
{
  "title": [
    {},
    {},
    {}
  ],
  "category": "coin",
  "issuer": {
    "code": "france"
  },
  "type": 1,
  "value": {
    "denomination": {},
    "currency": {}
  },
  "ruling_authority": [
    {}
  ],
  "shape": {
    "id": 1,
    "additional_details": []
  },
  "composition": {
    "composition_type": "plain",
    "core": {},
    "additional_details": []
  },
  "weight": 10,
  "size": 15,
  "thickness": 2,
  "orientation": "medal",
  "demonetization": {
    "is_demonetized": true,
    "demonetization_date": "2020-11-01"
  },
  "calendar": {
    "code": "gregorien"
  },
  "obverse": {
    "engravers": [],
    "description": [],
    "lettering": "Lettres",
    "lettering_translation": [],
    "picture": "https://www.ecb.europa.eu/euro/coins/common/shared/img/fr/France_1cent.jpg",
    "picture_copyright": "ECB",
    "picture_copyright_type": "site_autorise"
  },
  "reverse": {
    "engravers": [],
    "description": [],
    "lettering": "BLABLABLA",
    "lettering_translation": [],
    "picture": "https://www.ecb.europa.eu/euro/coins/common/shared/img/common_1cent_800.jpg",
    "picture_copyright": "ECB",
    "picture_copyright_type": "site_autorise"
  },
  "edge": {
    "description": [],
    "lettering": "TRANCHE",
    "lettering_translation": [],
    "picture": "https://fr.numista.com/catalogue/photos/france/8643-original.jpg",
    "picture_copyright": "Numista",
    "picture_copyright_type": "site_autorise"
  },
  "mints": [
    {}
  ],
  "comments": [
    {},
    {}
  ],
  "related_types": [
    {}
  ],
  "tags": [
    {},
    {}
  ],
  "references": [
    {}
  ]
}
```

#### Responses

| Code | Description |
|---|---|
| **201** | The type has been added to the catalogue. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key, or insufficient permission |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**201 — Response schema** (`application/json`) — identical to the [Get details about a type](#get-details-about-a-type) response schema (`id`, `url`, `title`, `object_type`, `issuer`, `issuing_entity`, `secondary_issuing_entity`, `min_year`, `max_year`, `value`, `ruler`, `demonetization`, `shape`, `composition`, `technique`, `weight`, `size`, `size2`, `thickness`, `orientation`, `obverse`, `reverse`, `edge`, `watermark`, `mints`, `printers`, `series`, `commemorated_topic`, `comments`, `related_types`, `tags`, `references`, `category` *(deprecated)*, `type` *(deprecated)*).

**Response sample (201)**

```json
{
  "id": 0,
  "url": "string",
  "title": "string",
  "object_type": {
    "id": 0,
    "name": "string"
  },
  "issuer": {
    "code": "string",
    "name": "string"
  },
  "issuing_entity": {
    "id": 0,
    "name": "string",
    "wikidata_id": "string"
  },
  "secondary_issuing_entity": {
    "id": 0,
    "name": "string",
    "wikidata_id": "string"
  },
  "min_year": 0,
  "max_year": 0,
  "value": {
    "text": "string",
    "numeric_value": 0.1,
    "numerator": 0,
    "denominator": 0,
    "currency": {}
  },
  "ruler": [
    {}
  ],
  "demonetization": {
    "is_demonetized": true,
    "demonetization_date": "2019-08-24"
  },
  "shape": "string",
  "composition": {
    "text": "string"
  },
  "technique": {
    "text": "string"
  },
  "weight": 0.1,
  "size": 0.1,
  "size2": 0.1,
  "thickness": 0.1,
  "orientation": "coin",
  "obverse": {
    "engravers": [],
    "designers": [],
    "description": "string",
    "lettering": "string",
    "lettering_scripts": [],
    "unabridged_legend": "string",
    "lettering_translation": "string",
    "picture": "string",
    "thumbnail": "string",
    "picture_copyright": "string",
    "picture_copyright_url": "string",
    "picture_license_name": "string",
    "picture_license_url": "string"
  },
  "reverse": { "…": "même structure que obverse" },
  "edge": { "…": "même structure que obverse" },
  "watermark": { "…": "même structure que obverse" },
  "mints": [
    {}
  ],
  "printers": [
    {}
  ],
  "series": "string",
  "commemorated_topic": "string",
  "comments": "string",
  "related_types": [
    {}
  ],
  "tags": [
    "string"
  ],
  "references": [
    {}
  ],
  "category": "coin",
  "type": "string"
}
```

> Dans l'exemple d'origine, `reverse`, `edge` et `watermark` sont écrits en entier avec exactement les mêmes champs que `obverse` (`engravers`, `designers`, `description`, `lettering`, `lettering_scripts`, `unabridged_legend`, `lettering_translation`, `picture`, `thumbnail`, `picture_copyright`, `picture_copyright_url`, `picture_license_name`, `picture_license_url`). Ils sont abrégés ici.

---

### Add an issue

`POST /types/{type_id}/issues`

This endpoint allows to add coin issues to the catalogue. It requires a specific permission associated to your API key.

**Authorization:** `ApiKeyAuth`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `type_id` | integer | ✅ | ID of the coin to which the issue is added |

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language of the response |

#### Request body (`application/json`, required)

Data related to the coin issue to add to the catalogue.

| Field | Type | Required | Description |
|---|---|---|---|
| `is_dated` | boolean | ✅ | Informs whether the issuance year is present on the coin |
| `year` | integer | | Issuance year as written on the coin. Mandatory for dated coins and ignored for non-dated coins. |
| `gregorian_year` | integer | | Issuance year in Gregorian calendar. If missing, it will be calculated automatically. Ignored for non-dated coins. |
| `min_year` | integer | | First year of issuance in Gregorian calendar, if the coin is non dated. Ignored for dated coins. |
| `max_year` | integer | | Last year of issuance in Gregorian calendar, if the coin is non dated. Ignored for dated coins. |
| `mint_letter` | string | | Mint letter |
| `marks` | array of objects | | List of marks (mint master mark, privy mark, die mark, etc.) |
| `signatures` | array of objects | | List of signatures |
| `mintage` | integer | | Quantity minted |
| `comment` | array of objects (`localized_label`) | | Comment about the issue |

**Request sample**

```json
{
  "is_dated": false,
  "min_year": -220,
  "max_year": -210,
  "mint_letter": "A",
  "mintage": 1000,
  "comment": [
    {},
    {}
  ]
}
```

#### Responses

| Code | Description |
|---|---|
| **201** | The issue has been added to the catalogue. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key, or insufficient permission |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**201 — Response schema** (`application/json`) — same schema as [Get the issues of a type](#get-the-issues-of-a-type) (one issue).

**Response sample (201)**

```json
{
  "id": 0,
  "is_dated": true,
  "year": 0,
  "gregorian_year": 0,
  "month": 1,
  "day": 1,
  "min_year": 0,
  "max_year": 0,
  "mint_letter": "string",
  "marks": [
    {}
  ],
  "signatures": [
    {}
  ],
  "mintage": 0,
  "references": [
    {}
  ],
  "comment": "string"
}
```

---

## Deprecated

> ⚠️ These endpoints are deprecated. **Do not use them for a new application.**

---

### Search for coins (Deprecated)

`GET /coins`

This endpoint was removed in the API version 3 and above. Please use the endpoint [`/types`](#search-the-catalogue) instead.

**Authorization:** `ApiKeyAuth`

#### Query parameters

| Name | Type | Required | Default | Values | Description |
|---|---|---|---|---|---|
| `lang` | string | | `en` | `en`, `es`, `fr` | Language |
| `q` | string | ✅ | | | Search query |
| `issuer` | string | | | | Issuer code. If provided, only the coins from the given issuer are returned. |
| `page` | integer | | `1` | | Page of results |
| `count` | integer (≤ 100) | | `50` | | Results per page |

#### Responses

| Code | Description |
|---|---|
| **200** | List of matching coins |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `count` | integer | ✅ | Total count of matching coins |
| `coins` | array of objects | ✅ | List of matching coins on the given page |

**Response sample (200)**

```json
{
  "count": 2,
  "coins": [
    {},
    {}
  ]
}
```

---

### Add a coin to the catalogue (Deprecated)

`POST /coins`

This endpoint was removed in the API version 3 and above. Please use the endpoint [`POST /types`](#add-a-type-to-the-catalogue) instead.

**Authorization:** `ApiKeyAuth`

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language of the response |

#### Request body (`application/json`, required)

Data related to the coin to add to the catalogue.

| Field | Type | Required | Description |
|---|---|---|---|
| `title` | array of objects (`localized_label`) | ✅ | Title of the coin |
| `issuer` | object | | Issuer |
| `type` | integer | | Type of coin |
| `value` | object | | Face value of the coin |
| `ruling_authority` | array of objects (1..5 items) | | Ruling authorities (emperor, queen, period, etc.) |
| `shape` | object | | Shape of the coin |
| `composition` | object | | Composition of coin (metallic content) |
| `weight` | number (float) | | Weight of the coin in grams |
| `size` | number (float) | | Size of coin (diameter) in millimeters |
| `thickness` | number (float) | | Thickness of the coin in millimeters |
| `orientation` | string | | Enum: `coin`, `medal`, `variable`, `three`, `nine` |
| `demonetization` | object | | Inform whether the coin is demonetized |
| `calendar` | object | | Calendar to which the year visible on the coin belongs |
| `obverse` | object (`coin_side_update`) | | **Deprecated** |
| `reverse` | object (`coin_side_update`) | | **Deprecated** |
| `edge` | object (`coin_side_update`) | | **Deprecated** |
| `mints` | array of objects | | Mints where the coin was minted |
| `series` | array of objects (`localized_label`) | | For coins which are part of a series, the name of the series |
| `commemorated_topic` | array of objects (`localized_label`) | | For commemorated coins, short description of the commemorated topic |
| `comments` | array of objects (`localized_label`) | | General comments about the coin (HTML format) |
| `related_coins` | array of objects | | List of related coins |
| `tags` | array of objects | | List of tags |
| `references` | array of objects (≤ 15 items) | | References of the coin in other catalogues |

**Request sample**

```json
{
  "title": [
    {},
    {}
  ],
  "issuer": {
    "code": "france"
  },
  "type": 1,
  "value": {
    "text": [],
    "numerator": 1,
    "denominator": 100,
    "currency": {}
  },
  "ruling_authority": [
    {}
  ],
  "shape": {
    "id": 1,
    "additional_details": []
  },
  "composition": {
    "composition_type": "plain",
    "core": {},
    "additional_details": []
  },
  "weight": 10,
  "size": 15,
  "thickness": 2,
  "orientation": "medal",
  "demonetization": {
    "is_demonetized": true,
    "demonetization_date": "2020-11-01"
  },
  "calendar": {
    "code": "gregorien"
  },
  "obverse": {
    "engravers": [],
    "description": [],
    "lettering": "Lettres",
    "lettering_translation": [],
    "picture": "https://www.ecb.europa.eu/euro/coins/common/shared/img/fr/France_1cent.jpg",
    "picture_copyright": "ECB",
    "picture_copyright_type": "site_autorise"
  },
  "reverse": {
    "engravers": [],
    "description": [],
    "lettering": "BLABLABLA",
    "lettering_translation": [],
    "picture": "https://www.ecb.europa.eu/euro/coins/common/shared/img/common_1cent_800.jpg",
    "picture_copyright": "ECB",
    "picture_copyright_type": "site_autorise"
  },
  "edge": {
    "description": [],
    "lettering": "TRANCHE",
    "lettering_translation": [],
    "picture": "https://fr.numista.com/catalogue/photos/france/8643-original.jpg",
    "picture_copyright": "Numista",
    "picture_copyright_type": "site_autorise"
  },
  "mints": [
    {}
  ],
  "comments": [
    {},
    {}
  ],
  "related_coins": [
    {}
  ],
  "tags": [
    {},
    {}
  ],
  "references": [
    {}
  ]
}
```

#### Responses

| Code | Description |
|---|---|
| **201** | The coin has been added to the catalogue. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key, or insufficient permission |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**201 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | integer | ✅ | Unique ID of the coin on Numista |
| `url` | string | | URL to the coin on Numista |
| `title` | string | ✅ | Title of the coin |
| `issuer` | object (`issuer`) | | |
| `min_year` | integer | | First year the coin was minted (Gregorian calendar). Spelled `minYear` in the API v1. |
| `max_year` | integer | | Last year the coin was minted (Gregorian calendar). Spelled `maxYear` in the API v1. |
| `type` | string | | Type of coin |
| `value` | object | | Face value of the coin |
| `ruler` | array of objects | | Ruling authorities (emperor, queen, period, etc.) |
| `shape` | string | | Shape of the coin |
| `composition` | object | | Composition of coin (metallic content) |
| `weight` | number (float) | | Weight of the coin in grams |
| `size` | number (float) | | Size in millimeters. For round items, the diameter; otherwise the main (largest) dimension. |
| `size2` | number (float) | | For non-round items, size of the second dimension in millimeters |
| `thickness` | number (float) | | Thickness of the coin in millimeters |
| `orientation` | string | | Enum: `coin`, `medal`, `variable`, `three`, `nine` |
| `obverse` | object (`coin_side`) | | |
| `reverse` | object (`coin_side`) | | |
| `edge` | object (`coin_side`) | | |
| `mints` | array of objects | | Mints where the coin was minted |
| `series` | string | | For coins which are part of a series, the name of the series |
| `commemorated_topic` | string | | For commemorated coins, short description of the commemorated topic |
| `comments` | string | | General comments about the coin (HTML format) |
| `related_coins` | array of objects | | List of related coins |
| `tags` | array of strings | | List of tags |
| `references` | array of objects (`reference`) | | References of the coin in other catalogues |

**Response sample (201)**

```json
{
  "id": 0,
  "url": "string",
  "title": "string",
  "issuer": {
    "code": "string",
    "name": "string"
  },
  "min_year": 0,
  "max_year": 0,
  "type": "string",
  "value": {
    "text": "string",
    "numeric_value": 0.1,
    "numerator": 0,
    "denominator": 0,
    "currency": {}
  },
  "ruler": [
    {}
  ],
  "shape": "string",
  "composition": {
    "text": "string"
  },
  "weight": 0.1,
  "size": 0.1,
  "size2": 0.1,
  "thickness": 0.1,
  "orientation": "coin",
  "obverse": {
    "engravers": [],
    "designers": [],
    "description": "string",
    "lettering": "string",
    "lettering_scripts": [],
    "unabridged_legend": "string",
    "lettering_translation": "string",
    "picture": "string",
    "thumbnail": "string",
    "picture_copyright": "string",
    "picture_copyright_url": "string",
    "picture_license_name": "string",
    "picture_license_url": "string"
  },
  "reverse": { "…": "même structure que obverse" },
  "edge": { "…": "même structure que obverse" },
  "mints": [
    {}
  ],
  "series": "string",
  "commemorated_topic": "string",
  "comments": "string",
  "related_coins": [
    {}
  ],
  "tags": [
    "string"
  ],
  "references": [
    {}
  ]
}
```

---

### Find a coin by ID (Deprecated)

`GET /coins/{coin_id}`

This endpoint was removed in the API version 3 and above. Please use the endpoint [`/types/{type_id}`](#get-details-about-a-type) instead.

**Authorization:** `ApiKeyAuth`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `coin_id` | integer | ✅ | ID of the coin to fetch |

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language |

#### Responses

| Code | Description |
|---|---|
| **200** | The coin has been found. Details are present in body. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The coin with given ID was not found |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`) — same fields as the `POST /coins` 201 response above (`id`, `url`, `title`, `issuer`, `min_year`, `max_year`, `type`, `value`, `ruler`, `shape`, `composition`, `weight`, `size`, `size2`, `thickness`, `orientation`, `obverse`, `reverse`, `edge`, `mints`, `series`, `commemorated_topic`, `comments`, `related_coins`, `tags`, `references`).

**Response sample (200)**

```json
{
  "id": 420,
  "url": "https://en.numista.com/420",
  "title": "5 Cents - Victoria",
  "issuer": {
    "code": "canada",
    "name": "Canada"
  },
  "min_year": 1858,
  "max_year": 1901,
  "type": "Standard circulation coin",
  "ruler": [
    {}
  ],
  "value": {
    "text": "5 Cents",
    "numeric_value": 0.05,
    "currency": {}
  },
  "shape": "Round",
  "composition": {
    "text": "Silver (.925)"
  },
  "weight": 1.167,
  "size": 15.494,
  "thickness": 0.7,
  "orientation": "coin",
  "obverse": {
    "engravers": [],
    "description": "The portrait in left profile of Victoria is surrounded with the inscriptions \"CANADA\" and \"VICTORIA DEI GRATIA REGINA\" (Victoria, Queen by the grace of God)",
    "lettering": "VICTORIA DEI GRATIA REGINA.\r\nCANADA",
    "picture": "https://en.numista.com/catalogue/photos/canada/1009-original.jpg",
    "thumbnail": "https://en.numista.com/catalogue/photos/canada/1009-135.jpg",
    "picture_copyright": "Heritage Auctions",
    "picture_copyright_url": "https://www.ha.com"
  },
  "reverse": {
    "engravers": [],
    "description": "The face value is surrounded with two maple boughs and the crown of Queen Victoria",
    "lettering": "5\r\nCENTS\r\n1858",
    "picture": "https://en.numista.com/catalogue/photos/canada/1010-original.jpg",
    "thumbnail": "https://en.numista.com/catalogue/photos/canada/1010-135.jpg",
    "picture_copyright": "Heritage Auctions",
    "picture_copyright_url": "https://www.ha.com"
  },
  "edge": {
    "description": "Reeded"
  },
  "references": [
    {},
    {}
  ]
}
```

---

### Find the issues of a coin (Deprecated)

`GET /coins/{coin_id}/issues`

This endpoint was removed in the API version 3 and above. Please use the endpoint [`/types/{type_id}/issues`](#get-the-issues-of-a-type) instead.

**Authorization:** `ApiKeyAuth`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `coin_id` | integer | ✅ | ID of the coin to fetch the issues from |

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language |

#### Responses

| Code | Description |
|---|---|
| **200** | The coin has been found. Details about mintage are present in body. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The coin with given ID was not found |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`) — array of issues, same fields as [Get the issues of a type](#get-the-issues-of-a-type) (`id`, `is_dated`, `year`, `gregorian_year`, `month`, `day`, `min_year`, `max_year`, `mint_letter`, `marks`, `signatures`, `mintage`, `references`, `comment`).

**Response sample (200)**

```json
[
  {
    "id": 51757,
    "is_dated": true,
    "year": 1823,
    "gregorian_year": 1823,
    "mint_letter": "R",
    "mintage": 1700000,
    "comment": "KM#360.1 (Rio de Janeiro)"
  },
  {
    "id": 51758,
    "is_dated": true,
    "year": 1824,
    "gregorian_year": 1824,
    "mint_letter": "R",
    "comment": "KM#360.1 (Rio de Janeiro, BRSA)"
  },
  {
    "id": 51759,
    "is_dated": true,
    "year": 1824,
    "gregorian_year": 1824,
    "mint_letter": "R",
    "mintage": 4955564,
    "comment": "KM#360.1 (Rio de Janeiro)"
  },
  {
    "id": 51767,
    "is_dated": true,
    "year": 1825,
    "gregorian_year": 1825,
    "mint_letter": "B",
    "mintage": 581808,
    "comment": "KM#360.2 (Bahia)"
  }
]
```

---

### Add a coin issue (Deprecated)

`POST /coins/{coin_id}/issues`

This endpoint was removed in the API version 3 and above. Please use the endpoint [`POST /types/{type_id}/issues`](#add-an-issue) instead.

**Authorization:** `ApiKeyAuth`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `coin_id` | integer | ✅ | ID of the coin to which the issue is added |

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language of the response |

#### Request body (`application/json`, required)

Data related to the coin issue to add to the catalogue. Same fields as [Add an issue](#add-an-issue): `is_dated` (required), `year`, `gregorian_year`, `min_year`, `max_year`, `mint_letter`, `marks`, `signatures`, `mintage`, `comment`.

**Request sample**

```json
{
  "is_dated": false,
  "min_year": -220,
  "max_year": -210,
  "mint_letter": "A",
  "mintage": 1000,
  "comment": [
    {},
    {}
  ]
}
```

#### Responses

| Code | Description |
|---|---|
| **201** | The coin issue has been added to the catalogue. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key, or insufficient permission |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**Response sample (201)**

```json
{
  "id": 0,
  "is_dated": true,
  "year": 0,
  "gregorian_year": 0,
  "month": 1,
  "day": 1,
  "min_year": 0,
  "max_year": 0,
  "mint_letter": "string",
  "marks": [
    {}
  ],
  "signatures": [
    {}
  ],
  "mintage": 0,
  "references": [
    {}
  ],
  "comment": "string"
}
```

---

### Get the coins owned by a user (Deprecated)

`GET /users/{user_id}/collected_coins`

This endpoint was removed in the API version 3 and above. Please use the endpoint [`/users/{user_id}/collected_items`](#get-the-items-owned-by-a-user) instead.

**Authorization:** `ApiKeyAuth` + `OAuth2`

#### Path parameters

| Name | Type | Required | Description |
|---|---|---|---|
| `user_id` | integer | ✅ | ID of the user |

#### Query parameters

| Name | Type | Default | Values | Description |
|---|---|---|---|---|
| `lang` | string | `en` | `en`, `es`, `fr` | Language |
| `coin` | integer | | | Coin type ID. If provided, only coins of the given coin type are returned. |

#### Responses

| Code | Description |
|---|---|
| **200** | The list of coins in the user collection is returned. |
| **400** | Invalid value for a parameter or missing value for a mandatory parameter |
| **401** | Invalid or missing API key |
| **404** | The user with given ID does not exist. |
| **429** | You sent too many simultaneous requests or you reached the limit of your monthly quota. |

**200 — Response schema** (`application/json`)

| Field | Type | Required | Description |
|---|---|---|---|
| `coin_count` | integer | ✅ | Count of coins owned by the user |
| `coin_for_swap_count` | integer | ✅ | Count of coins offered for swap by the user |
| `coin_type_count` | integer | ✅ | Count of different coin types owned by the user |
| `coin_type_for_swap_count` | integer | ✅ | Count of different coin types offered for swap by the user |
| `collected_coins` | array of objects (`collected_item`) | ✅ | List of collected coins |

**Response sample (200)**

```json
{
  "coin_count": 0,
  "coin_for_swap_count": 0,
  "coin_type_count": 0,
  "coin_type_for_swap_count": 0,
  "collected_coins": [
    {}
  ]
}
```

---

*Source : Numista API Documentation 3.36.4 — © Numista.com 2007 – 2026.*
