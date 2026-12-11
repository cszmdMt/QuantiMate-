"""Use case: a rendszerelemek állapotának összegyűjtése."""

from dataclasses import dataclass

from app.domain.ports.providers import ComponentHealth, ComponentState, IHealthProbe


@dataclass(frozen=True, slots=True)
class HealthReport:
    status: str  # "ok" | "degraded"
    version: str
    components: list[ComponentHealth]

    @property
    def linked(self) -> int:
        return sum(1 for c in self.components if c.state is not ComponentState.OFFLINE)


class CheckHealth:
    def __init__(self, probes: list[IHealthProbe], version: str) -> None:
        self._probes = probes
        self._version = version

    def execute(self) -> HealthReport:
        components = [probe.check() for probe in self._probes]
        degraded = any(c.state is ComponentState.OFFLINE for c in components)
        return HealthReport(
            status="degraded" if degraded else "ok",
            version=self._version,
            components=components,
        )
