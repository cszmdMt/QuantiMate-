/** Közös alaposztály az API gateway-ekhez: HTTP kliens + leképezés egy helyen. */
export class BaseApiService {
  constructor(httpClient) {
    this.http = httpClient;
  }

  async fetchMapped(path, mapper, options) {
    const json = await this.http.get(path, options);
    return mapper(json);
  }
}
