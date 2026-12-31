"""Confirmed BDT repayment schedules for review before API integration."""

from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .engine import Budget, monthly_surplus, recovery_months, rate_scenarios


Amount = Annotated[Decimal, Field(ge=0, le=10**10, decimal_places=2)]


class Instalment(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    month: int = Field(strict=True, ge=1, le=600)
    principal: Amount
    interest: Amount
    fee: Amount

    @property
    def payment(self):
        return self.principal + self.interest + self.fee


class FinancedBudget(Budget):
    """Cost includes the borrowed principal. Schedule charges are additional."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    borrowed: Amount = Field(gt=0)
    schedule: tuple[Instalment, ...] = Field(min_length=1, max_length=600)

    @model_validator(mode="after")
    def validate_schedule(self):
        if self.borrowed > self.cost:
            raise ValueError("principal_exceeds_cost")
        for month, row in enumerate(self.schedule, 1):
            if row.month != month:
                raise ValueError("missing_or_out_of_order_month")
        if sum(row.principal for row in self.schedule) != self.borrowed:
            raise ValueError("principal_mismatch")
        return self


def project(plan: FinancedBudget):
    """Track cash during the contract and reserve every remaining payment at end."""
    left = monthly_surplus(plan)
    interest = sum(row.interest for row in plan.schedule)
    fees = sum(row.fee for row in plan.schedule)
    opening = plan.borrowed - plan.cost
    cash = opening
    outstanding = plan.borrowed
    flow = []
    for month in range(1, plan.months + 1):
        payment = Decimal(0)
        if month <= len(plan.schedule):
            row = plan.schedule[month - 1]
            payment = row.payment
            outstanding -= row.principal
        available = left - payment
        cash += available
        flow.append(dict(month=month, payment=payment, available=available,
                         cash=cash, outstanding=outstanding))

    remaining = sum((row.payment for row in plan.schedule[plan.months:]), Decimal(0))
    # Cost recovery assumes a constant monthly surplus. It can exceed the term.
    return dict(
        scenarios=rate_scenarios(plan, plan.cost + interest + fees),
        opening=opening,
        interest=interest,
        fees=fees,
        flow=flow,
        remaining_due=remaining,
        balance=cash - remaining,
        months=recovery_months(plan.cost + interest + fees, left),
        limit=max(Decimal(0), left * plan.months - interest - fees),
    )
