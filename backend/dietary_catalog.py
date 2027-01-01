"""Вымышленные сценарии для demo001..003, НЕ сведения о реальных товарах.

При подключении внешнего каталога требуются состав, происхождение,
полнота и версия данных. Отсутствующее поле не превращать в False/пустой список.
"""
from dataclasses import dataclass
from types import MappingProxyType
from typing import Mapping

CATALOG_VERSION = "demo_dietary_v1"


@dataclass(frozen=True)
class ProductFacts:
    id: str
    name: str
    ingredients: str | None
    contains: frozenset[str]
    may_contain: frozenset[str]
    ingredients_complete: bool
    precautionary_complete: bool
    preferences: Mapping[str, bool | None]


PRODUCTS = MappingProxyType({
    "oatmeal": ProductFacts(
        "oatmeal", "Овсяные хлопья", "Овсяные хлопья.",
        frozenset({"gluten_cereals"}), frozenset({"milk"}), True, False,
        MappingProxyType({"vegan": True, "vegetarian": True, "no_pork": True}),
    ),
    "yogurt": ProductFacts(
        "yogurt", "Йогурт натуральный", "Молоко, закваска.",
        frozenset({"milk"}), frozenset(), True, False,
        MappingProxyType({"vegan": False, "vegetarian": True, "no_pork": True}),
    ),
    # Намеренно неполные данные: нельзя выводить состав только из названия.
    "apple": ProductFacts(
        "apple", "Яблоко", None, frozenset(), frozenset(), False, False,
        MappingProxyType({"vegan": None, "vegetarian": None, "no_pork": None}),
    ),
})
